import {
  assertCasePath,
  type CaseChange,
  type CaseEntry,
  type CaseSource,
  CaseSourceError,
  comparePaths,
} from "./CaseSource";

/** Bundled fixture files: text is stored as UTF-8. */
export interface FixtureTree {
  files: Record<string, Uint8Array | string>;
  /** Folders with nothing in them. Folders that hold files are implied by their paths. */
  emptyFolders?: string[];
}

interface Platform {
  TextEncoder: new () => { encode(text: string): Uint8Array };
}
const platform = globalThis as unknown as Platform;

const toBytes = (content: Uint8Array | string) =>
  typeof content === "string"
    ? new platform.TextEncoder().encode(content)
    : new Uint8Array(content);

const parentsOf = (path: string) => {
  const parts = path.split("/");
  return parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join("/"));
};

/**
 * An in-memory case for tests, stories and the web demo (ADR-022). `put` and `remove` change it
 * the way an editor or a file manager would change a folder, so `watch` can be exercised; they
 * aren't part of `CaseSource`.
 */
export class FixtureSource implements CaseSource {
  readonly #files = new Map<string, Uint8Array>();
  readonly #emptyFolders = new Set<string>();
  readonly #listeners = new Set<(changes: CaseChange[]) => void>();

  constructor(tree: FixtureTree) {
    for (const [path, content] of Object.entries(tree.files)) {
      assertCasePath(path);
      this.#files.set(path, toBytes(content));
    }
    for (const path of tree.emptyFolders ?? []) {
      assertCasePath(path);
      this.#emptyFolders.add(path);
    }
    for (const path of this.#files.keys()) {
      for (const parent of parentsOf(path)) {
        if (this.#files.has(parent)) throw new CaseSourceError("invalid-path", parent);
        this.#emptyFolders.delete(parent);
      }
    }
    for (const folder of this.#emptyFolders) {
      if (this.#files.has(folder)) throw new CaseSourceError("invalid-path", folder);
    }
  }

  async list(): Promise<CaseEntry[]> {
    const folders = new Set(this.#emptyFolders);
    for (const path of this.#files.keys())
      for (const parent of parentsOf(path)) folders.add(parent);
    const entries: CaseEntry[] = [
      ...[...folders].map((path): CaseEntry => ({ kind: "folder", path })),
      ...[...this.#files].map(
        ([path, bytes]): CaseEntry => ({ kind: "file", path, size: bytes.byteLength }),
      ),
    ];
    return entries.sort((a, b) => comparePaths(a.path, b.path));
  }

  async read(path: string): Promise<Uint8Array> {
    assertCasePath(path);
    const bytes = this.#files.get(path);
    if (bytes) return new Uint8Array(bytes);
    const isFolder =
      this.#emptyFolders.has(path) ||
      [...this.#files.keys()].some((file) => file.startsWith(`${path}/`));
    throw new CaseSourceError(isFolder ? "not-a-file" : "not-found", path);
  }

  watch(listener: (changes: CaseChange[]) => void): () => void {
    // Each call registers its own subscription, even for the same listener function.
    const subscription = (changes: CaseChange[]) => listener(changes);
    this.#listeners.add(subscription);
    return () => this.#listeners.delete(subscription);
  }

  /** Adds or replaces a file and reports it as one change. */
  put(path: string, content: Uint8Array | string): void {
    assertCasePath(path);
    if ((this.#emptyFolders.has(path) || this.#isParentFolder(path)) && !this.#files.has(path)) {
      throw new CaseSourceError("not-a-file", path);
    }
    for (const parent of parentsOf(path)) {
      if (this.#files.has(parent)) throw new CaseSourceError("invalid-path", path);
      this.#emptyFolders.delete(parent);
    }
    const type = this.#files.has(path) ? "changed" : "added";
    this.#files.set(path, toBytes(content));
    this.#emit([{ type, path }]);
  }

  /** Removes a file and reports it as one change. Its folders stay, as on a disk. */
  remove(path: string): void {
    assertCasePath(path);
    if (!this.#files.delete(path)) throw new CaseSourceError("not-found", path);
    for (const parent of parentsOf(path)) {
      if (!this.#isParentFolder(parent)) this.#emptyFolders.add(parent);
    }
    this.#emit([{ type: "removed", path }]);
  }

  #isParentFolder(path: string): boolean {
    return [...this.#files.keys()].some((file) => file.startsWith(`${path}/`));
  }

  #emit(changes: CaseChange[]): void {
    for (const listener of [...this.#listeners]) listener(changes);
  }
}
