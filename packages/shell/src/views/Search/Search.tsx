import type { CaseSource } from "@burn/case-model";
import { EmptyState, ErrorState, FileIcon, ScrollArea, SearchField, Text } from "@burn/ui";
import { type KeyboardEvent, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useEntries } from "../../files/useEntries";
import {
  useScrollMemory,
  useViewState,
  type ViewStateStore,
  viewState,
} from "../../layout/view-state";
import type { OpenableItem } from "../../registries/openers";
import { type FoundFile, KEPT, search, textsOf } from "./find";
import styles from "./Search.module.css";

export type SearchProps = {
  /** The open case; null while it loads. */
  source: Pick<CaseSource, "list" | "watch" | "read"> | null;
  /** Why the case couldn't be read. */
  error?: string | null;
  /** The key what was typed is kept under. */
  stateKey: string;
  /** Opens a file at a line. A click looks at it; a double click keeps it (`pin`). */
  onOpen: (item: OpenableItem, how: { pin: boolean }) => void;
  store?: ViewStateStore;
  className?: string;
};

/** Set to ask for the field: the keys and the bar do, and a view that opens on its own doesn't. */
export const askedKey = (stateKey: string) => `${stateKey}/asked`;

/** One letter is in every file. */
const LEAST = 2;
/** Lines of a file, and files, before "more". */
const LINES = 5;
const FILES = 100;
/** Typing goes on for at least this long before a search starts. */
const SETTLE = 120;

type Results = {
  words: string;
  found: readonly FoundFile[];
  unread: readonly string[];
  done: boolean;
};
const nothing: Results = { words: "", found: [], unread: [], done: true };

/** Searches the case for `words`, and hands over what it has as it goes. */
function useSearch(
  source: SearchProps["source"],
  paths: readonly string[] | undefined,
  words: string,
) {
  const [results, setResults] = useState<Results>(nothing);
  const texts = useMemo(() => source && textsOf(source), [source]);
  useEffect(() => () => texts?.stop(), [texts]);
  useEffect(() => {
    if (!texts || !paths || words.length < LEAST) {
      setResults(nothing);
      return;
    }
    const stop = new AbortController();
    const found: FoundFile[] = [];
    const unread: string[] = [];
    let shown = 0;
    const show = (done: boolean) => {
      shown = performance.now();
      setResults({ words, found: [...found], unread: [...unread], done });
    };
    // What the last search found stays until this one has something to say.
    const soon = () => performance.now() - shown > SETTLE && show(false);
    const timer = setTimeout(() => {
      shown = performance.now();
      void search({
        words,
        paths,
        texts: texts.read,
        signal: stop.signal,
        onFound: (file) => {
          found.push(file);
          soon();
        },
        onUnread: (path) => void unread.push(path),
      }).then(() => stop.signal.aborted || show(true));
    }, SETTLE);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [texts, paths, words]);
  return results;
}

const counted = (count: number, one: string, many = `${one}s`) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;

/** What was found, in one line: what a reader of the case has to know before trusting a "nothing". */
function summary({ words, found, done }: Results) {
  const lines = found.reduce((sum, { count }) => sum + count, 0);
  if (found.length === 0) return done ? `Nothing says “${words}”.` : "Searching…";
  const names = found.filter(({ count }) => count === 0).length;
  const where = counted(found.length - names, "file");
  const said = lines > 0 ? `${counted(lines, "line")} in ${where}` : "";
  const called = names > 0 ? `${counted(names, "file")} by name` : "";
  return [said, called].filter(Boolean).join(", ") + (done ? "" : "…");
}

function File({
  file,
  onOpen,
}: {
  file: FoundFile;
  onOpen: (path: string, line: number | undefined, pin: boolean) => void;
}) {
  const [all, setAll] = useState(false);
  const { path, lines, count } = file;
  const at = path.lastIndexOf("/") + 1;
  const shown = all ? lines : lines.slice(0, LINES);
  const first = lines[0]?.number;
  return (
    <li className={styles.file}>
      <button
        type="button"
        data-row
        className={styles.name}
        title={path}
        onClick={() => onOpen(path, first, false)}
        onDoubleClick={() => onOpen(path, first, true)}
      >
        <FileIcon path={path} kind="file" />
        <span className={styles.title}>{path.slice(at)}</span>
        <span className={styles.folder}>{path.slice(0, Math.max(at - 1, 0))}</span>
        {count > 0 && <span className={styles.count}>{count.toLocaleString("en-US")}</span>}
      </button>
      {shown.map(({ number, before, hit, after }) => (
        <button
          key={number}
          type="button"
          data-row
          className={styles.line}
          onClick={() => onOpen(path, number, false)}
          onDoubleClick={() => onOpen(path, number, true)}
        >
          <span className={styles.number}>{number}</span>
          <span className={styles.text}>
            {before}
            <mark className={styles.hit}>{hit}</mark>
            {after}
          </span>
        </button>
      ))}
      {!all && lines.length > LINES && (
        <button type="button" data-row className={styles.more} onClick={() => setAll(true)}>
          {counted(count - LINES, "more line", "more lines")}
        </button>
      )}
      {all && count > KEPT && (
        <Text as="p" size="sm" tone="faint" className={styles.rest}>
          The first {KEPT}. The file has the other {(count - KEPT).toLocaleString("en-US")}.
        </Text>
      )}
    </li>
  );
}

/** Finds words anywhere in the case, by file, and opens each at its line (BW-07-C24). */
export function Search({
  source,
  error = null,
  stateKey,
  onOpen,
  store = viewState,
  className,
}: SearchProps) {
  const { entries, error: failed, retry } = useEntries(source);
  const paths = useMemo(
    () => entries?.flatMap((entry) => (entry.kind === "file" ? [entry.path] : [])),
    [entries],
  );
  const [query, setQuery] = useViewState(`${stateKey}/query`, "", store);
  const [asked] = useViewState(askedKey(stateKey), 0, store);
  const [limit, setLimit] = useState(FILES);
  const words = query.trim();
  const results = useSearch(source, paths, words);
  const found = useDeferredValue(results.found);
  const field = useRef<HTMLInputElement>(null);
  const viewport = useScrollMemory<HTMLDivElement>(stateKey, store);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (asked === 0) return;
    field.current?.focus();
    field.current?.select();
  }, [asked]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another search starts from the top.
  useEffect(() => setLimit(FILES), [results.words]);

  const open = (path: string, line: number | undefined, pin: boolean) =>
    onOpen(
      {
        type: "file",
        id: path,
        title: path.slice(path.lastIndexOf("/") + 1),
        ...(line !== undefined && { line }),
      },
      { pin },
    );
  /** The arrows go from the field into what was found, through it, and back. */
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const rows = [...(root.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [])];
    const at = rows.indexOf(document.activeElement as HTMLElement);
    const inField = document.activeElement === field.current;
    if (at < 0 && !inField) return;
    event.preventDefault();
    const next = at + (event.key === "ArrowDown" ? 1 : -1);
    if (next === -1) field.current?.focus();
    else rows[Math.min(Math.max(next, 0), rows.length - 1)]?.focus();
  };

  if (error !== null) return <ErrorState title="The case couldn't be read" detail={error} />;
  if (failed !== undefined)
    return <ErrorState title="The files couldn't be listed" detail={failed} onRetry={retry} />;
  const searched = words.length >= LEAST && results.words !== "";
  return (
    // biome-ignore lint/a11y/useSemanticElements: a named group of the panel, not a form's fieldset.
    <div
      ref={root}
      role="group"
      aria-label="Search"
      data-testid="search"
      className={[styles.root, className].filter(Boolean).join(" ")}
      onKeyDown={onKeyDown}
    >
      <div className={styles.head}>
        <SearchField
          ref={field}
          label="Search every file"
          value={query}
          onChange={setQuery}
          onKeyDown={(event) => {
            const first = found[0];
            if (event.key === "Enter" && first) open(first.path, first.lines[0]?.number, true);
          }}
        />
        <Text as="p" size="sm" tone="muted" role="status" className={styles.said}>
          {searched ? summary(results) : ""}
        </Text>
        {searched && results.done && results.unread.length > 0 && (
          <Text
            as="p"
            size="sm"
            tone="faint"
            className={styles.said}
            title={results.unread.slice(0, 20).join("\n")}
          >
            {counted(results.unread.length, "file")} not searched: no text to read.
          </Text>
        )}
      </div>
      {searched && found.length > 0 ? (
        <ScrollArea viewportRef={viewport} viewport={{ tabIndex: -1, className: styles.view }}>
          <ul className={styles.found} aria-label="Found">
            {found.slice(0, limit).map((file) => (
              <File key={`${results.words}/${file.path}`} file={file} onOpen={open} />
            ))}
          </ul>
          {found.length > limit && (
            <button
              type="button"
              data-row
              className={styles.more}
              onClick={() => setLimit((now) => now + FILES)}
            >
              {counted(found.length - limit, "more file", "more files")}
            </button>
          )}
        </ScrollArea>
      ) : (
        !searched && (
          <EmptyState icon="search" title="Words, an address, an amount: any file that has them." />
        )
      )}
    </div>
  );
}
