import {
  assertCasePath,
  type CaseChange,
  type CaseEntry,
  type CaseSource,
  CaseSourceError,
  type CaseSourceErrorCode,
  comparePaths,
} from "@burn/case-model";

/** Asks the Rust side (`src-tauri/src/main.rs`). Tauri's own `invoke`, or a test's. */
export type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;

type Listed =
  | { kind: "file"; path: string; size: number; modified: number }
  | { kind: "folder"; path: string };
/** Each file, and what tells it from a changed one. */
type Seen = Map<string, string>;

const codes: readonly string[] = [
  "not-found",
  "not-a-file",
  "invalid-path",
] satisfies CaseSourceErrorCode[];

/** What was refused, as every source says it; anything else in the machine's own words. */
function refusal(reason: unknown): Error {
  if (reason instanceof Error) return reason;
  const { code, path = "", why } = (reason ?? {}) as { code?: string; path?: string; why?: string };
  if (code !== undefined && codes.includes(code))
    return new CaseSourceError(code as CaseSourceErrorCode, path);
  return new Error(why ? [path, why].filter(Boolean).join(": ") : String(reason));
}

/**
 * The case folder open in the desktop app (ADR-022). The Rust side holds the folder and answers for
 * what is in it, so nothing here can name another. Read-only until M11 (BW-11-02).
 */
export class TauriFolderSource implements CaseSource {
  readonly #invoke: Invoke;
  readonly #every: number;
  readonly #listeners = new Set<(changes: CaseChange[]) => void>();
  #seen: Seen | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;

  /** `every` is how long to wait between looks for changes, in milliseconds. */
  constructor(invoke: Invoke, every = 2_000) {
    this.#invoke = invoke;
    this.#every = every;
  }

  async list(): Promise<CaseEntry[]> {
    const listed = await this.#look();
    this.#seen ??= seenIn(listed);
    return listed
      .map(
        (entry): CaseEntry =>
          entry.kind === "file"
            ? { kind: "file", path: entry.path, size: entry.size }
            : { kind: "folder", path: entry.path },
      )
      .sort((a, b) => comparePaths(a.path, b.path));
  }

  async read(path: string): Promise<Uint8Array> {
    assertCasePath(path);
    try {
      return new Uint8Array((await this.#invoke("read_file", { path })) as ArrayBuffer);
    } catch (reason) {
      throw refusal(reason);
    }
  }

  watch(listener: (changes: CaseChange[]) => void): () => void {
    const subscription = (changes: CaseChange[]) => listener(changes);
    this.#listeners.add(subscription);
    this.#wait();
    return () => {
      this.#listeners.delete(subscription);
      if (this.#listeners.size > 0) return;
      clearTimeout(this.#timer);
      this.#timer = undefined;
    };
  }

  async #look(): Promise<Listed[]> {
    try {
      return (await this.#invoke("list_files")) as Listed[];
    } catch (reason) {
      throw refusal(reason);
    }
  }

  #wait(): void {
    if (this.#timer !== undefined) return;
    const own = setTimeout(async () => {
      await this.#compare();
      // Stopped while it looked: whoever watches now has a timer of their own.
      if (this.#timer !== own) return;
      this.#timer = undefined;
      this.#wait();
    }, this.#every);
    this.#timer = own;
  }

  async #compare(): Promise<void> {
    // Nobody is looking at a window that is hidden or minimised. It catches up when it is back.
    if (globalThis.document?.hidden) return;
    // A look that fails, a drive pulled out say, is no news of any file. The next may answer.
    const listed = await this.#look().catch(() => undefined);
    if (!listed) return;
    const [before, now] = [this.#seen, seenIn(listed)];
    this.#seen = now;
    if (!before) return;
    const changes: CaseChange[] = [];
    for (const [path, mark] of now) {
      const was = before.get(path);
      if (was !== mark) changes.push({ type: was === undefined ? "added" : "changed", path });
    }
    for (const path of before.keys()) if (!now.has(path)) changes.push({ type: "removed", path });
    if (changes.length > 0) for (const tell of [...this.#listeners]) tell(changes);
  }
}

const seenIn = (listed: readonly Listed[]): Seen =>
  new Map(
    listed.flatMap((entry) =>
      entry.kind === "file" ? [[entry.path, `${entry.modified}/${entry.size}`] as const] : [],
    ),
  );
