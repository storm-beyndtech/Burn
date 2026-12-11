import { RelativePath } from "../schema/primitives";

/**
 * Where a case's files come from: bundled fixtures, a local folder, the desktop app or the Rugburn
 * API (02-architecture, ADR-013, ADR-022). Every view and the knowledge-graph index read a case
 * only through this interface, and every implementation passes the same contract suite
 * (`caseSourceContract`). `write` and `rename` arrive in M11 (BW-11-02).
 *
 * Paths are relative to the case root, with forward slashes and no `.` or `..` segments.
 */
export interface CaseSource {
  /** Every file and folder in the case, each once, sorted by path. */
  list(): Promise<CaseEntry[]>;
  /** A file's exact bytes. The caller owns the returned array. */
  read(path: string): Promise<Uint8Array>;
  /**
   * Calls `listener` with each batch of changes from now on. Returns the function that stops it.
   * A batch lists each changed path once.
   */
  watch(listener: (changes: CaseChange[]) => void): () => void;
}

export type CaseEntry =
  | { kind: "file"; path: string; size: number }
  | { kind: "folder"; path: string };

export interface CaseChange {
  type: "added" | "changed" | "removed";
  path: string;
}

export type CaseSourceErrorCode = "not-found" | "not-a-file" | "invalid-path";

/** Why a source refused a request. Sources throw this, never a bare Error, for these cases. */
export class CaseSourceError extends Error {
  readonly code: CaseSourceErrorCode;
  readonly path: string;

  constructor(code: CaseSourceErrorCode, path: string) {
    super(`${code}: ${path}`);
    this.name = "CaseSourceError";
    this.code = code;
    this.path = path;
  }
}

/** Throws `invalid-path` unless `path` is a path inside the case root. */
export function assertCasePath(path: string): void {
  if (!RelativePath.safeParse(path).success) throw new CaseSourceError("invalid-path", path);
}

/** Byte-wise path order (the same on every platform and locale). */
export function comparePaths(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
