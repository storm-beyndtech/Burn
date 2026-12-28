// BW-07-C24: finds words in the case's files. It works through them on the page's own thread, a few
// milliseconds at a time, so nothing on screen waits for it. A file it can't read is said, never
// skipped in silence: no result must mean the words aren't there.
import type { CaseSource } from "@burn/case-model";

/** One line that has the words: what stands before them, the words as written, and what follows. */
export interface FoundLine {
  /** Counted from 1. */
  number: number;
  before: string;
  hit: string;
  after: string;
}

export interface FoundFile {
  path: string;
  /** The first lines that have the words, up to `KEPT`. */
  lines: readonly FoundLine[];
  /** How many lines have them. */
  count: number;
  /** Its path has them. */
  named: boolean;
}

/** Lines kept of one file. The file itself has the rest. */
export const KEPT = 200;
/** Little enough that the words themselves show in the narrowest pane. */
const BEFORE = 14;
const AFTER = 200;
/** How much text is gone through before the clock is looked at. */
const STRETCH = 1 << 20;
/** How long it may keep the page, in milliseconds. */
const TURN = 8;
/** Text kept between searches, in characters: the next letter typed doesn't read the case again. */
const MEMORY = 64 * 1024 * 1024;
const AT_ONCE = 8;

const NOT_TEXT =
  /\.(png|jpe?g|gif|webp|avif|bmp|ico|pdf|zip|7z|rar|tar|tgz|xlsx?|docx?|pptx?|db|sqlite|parquet|mp4|webm)$/i;
const NOTES = /\.(md|markdown|txt)$/i;

const pause = () => new Promise<void>((resolve) => setTimeout(resolve));

/** What people wrote comes first, then the data, each in the order of the file list. */
export const inOrder = (paths: readonly string[]) => [
  ...paths.filter((path) => NOTES.test(path)),
  ...paths.filter((path) => !NOTES.test(path)),
];

/** A file's text, or undefined for one that isn't text. */
function textIn(bytes: Uint8Array): string | undefined {
  if (bytes.subarray(0, 8192).includes(0)) return undefined;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

export type Texts = (path: string) => Promise<string | undefined>;

/** Reads files as text, and keeps the first of them for the next search. */
export function textsOf(source: Pick<CaseSource, "read" | "watch">) {
  /** By path. Undefined for a file that was read and isn't text. */
  const kept = new Map<string, string | undefined>();
  let size = 0;
  const forget = (path: string) => {
    size -= kept.get(path)?.length ?? 0;
    kept.delete(path);
  };
  const stop = source.watch((changes) => {
    for (const { path } of changes) forget(path);
  });
  const read: Texts = async (path) => {
    if (kept.has(path)) return kept.get(path);
    if (NOT_TEXT.test(path)) return undefined;
    let bytes: Uint8Array;
    try {
      bytes = await source.read(path);
    } catch {
      // It may be there the next time, so this isn't kept.
      return undefined;
    }
    const text = textIn(bytes);
    const length = text?.length ?? 0;
    if (!kept.has(path) && size + length <= MEMORY) {
      kept.set(path, text);
      size += length;
    }
    return text;
  };
  return { read, stop };
}

/** The words as a pattern: any case, and nothing in them means anything but itself. */
const patternOf = (words: string) => new RegExp(words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");

function lineAt(
  text: string,
  number: number,
  at: number,
  length: number,
): FoundLine & { end: number } {
  const start = text.lastIndexOf("\n", at - 1) + 1;
  const next = text.indexOf("\n", at);
  const end = next < 0 ? text.length : next;
  const from = Math.max(start, at - BEFORE);
  const to = Math.min(end, at + length + AFTER);
  const before = text.slice(from, at).trimStart();
  return {
    number,
    before: from > start ? `…${before}` : before,
    hit: text.slice(at, at + length),
    after: text.slice(at + length, to).trimEnd() + (to < end ? "…" : ""),
    end,
  };
}

export interface SearchJob {
  /** At least one character, with no line break in it. */
  words: string;
  paths: readonly string[];
  texts: Texts;
  signal: AbortSignal;
  onFound: (file: FoundFile) => void;
  /** A file that couldn't be searched. */
  onUnread: (path: string) => void;
}

/** Goes through every file. Ends early, and says nothing more, once `signal` is aborted. */
export async function search({ words, paths, texts, signal, onFound, onUnread }: SearchJob) {
  const pattern = patternOf(words);
  const named = (path: string) => path.toLowerCase().includes(words.toLowerCase());
  const files = inOrder(paths);
  const coming: Promise<string | undefined>[] = [];
  let since = performance.now();
  const breathe = async () => {
    if (performance.now() - since < TURN) return;
    await pause();
    since = performance.now();
  };
  for (const [index, path] of files.entries()) {
    while (coming.length < AT_ONCE && index + coming.length < files.length)
      coming.push(texts(files[index + coming.length] as string));
    const text = await coming.shift();
    if (signal.aborted) return;
    if (text === undefined) {
      onUnread(path);
      if (named(path)) onFound({ path, lines: [], count: 0, named: true });
      continue;
    }
    const lines: FoundLine[] = [];
    let count = 0;
    let number = 1;
    let counted = 0;
    let from = 0;
    while (from < text.length) {
      // The end of a stretch may cut the words in two, so each reaches a little into the next.
      const stretch = text.slice(from, from + STRETCH + words.length - 1);
      pattern.lastIndex = 0;
      let after = from + STRETCH;
      for (let hit = pattern.exec(stretch); hit; hit = pattern.exec(stretch)) {
        const at = from + hit.index;
        count += 1;
        let end: number;
        if (lines.length < KEPT) {
          for (let next = text.indexOf("\n", counted); next >= 0 && next < at; ) {
            number += 1;
            counted = next + 1;
            next = text.indexOf("\n", counted);
          }
          const { end: over, ...line } = lineAt(text, number, at, hit[0].length);
          lines.push(line);
          end = over;
        } else {
          const next = text.indexOf("\n", at);
          end = next < 0 ? text.length : next;
        }
        // A line counts once, however often it has the words.
        if (end - from >= stretch.length) {
          after = end;
          break;
        }
        pattern.lastIndex = end - from;
      }
      from = Math.max(after, from + 1);
      await breathe();
      if (signal.aborted) return;
    }
    if (count > 0 || named(path)) onFound({ path, lines, count, named: named(path) });
  }
}
