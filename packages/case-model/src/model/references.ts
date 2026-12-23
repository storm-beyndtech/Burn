import { parseFrontmatter, text } from "../graph/extract/frontmatter";
import { sha256Hex } from "../import/prepared-case-v2";
import { proseLines } from "../links/parse";
import type { RecordReference } from "../schema/reference";
import type { CaseSource } from "../sources/CaseSource";

/**
 * Durable record references (ADR-032, BW-05-11). A reference names a record by its case and id,
 * so it still resolves after the file moves. Resolving gives the record, says it's missing, or
 * reports a collision; it never quietly picks one. When the reference is pinned to a digest and
 * the content now differs, it says so.
 *
 * Reading a case only lists and reads: nothing is written, and ids aren't assigned.
 */

/** Where one record or block is, and the digest of what it says now. */
export interface RecordLocation {
  kind: RecordReference["kind"];
  id: string;
  path: string;
  line: number;
  /** `sha256:` of the record's file bytes, or of the block's lines. */
  digest: string;
}

/** Every record and block id in one case, with each place it's written. */
export interface RecordTable {
  namespace: string;
  /** Keyed `record:<id>` or `block:<id>`; more than one location is a collision. */
  locations: Map<string, RecordLocation[]>;
}

export type Resolution =
  | { status: "found"; location: RecordLocation }
  | {
      /** The record is there, but its content isn't what the reference pinned. */
      status: "changed";
      location: RecordLocation;
      pinned: string;
    }
  | { status: "missing" }
  | { status: "collision"; candidates: RecordLocation[] }
  | {
      /** The reference names another case. */
      status: "other-case";
      namespace: string;
    };

interface Platform {
  TextEncoder: new () => { encode(text: string): Uint8Array };
  TextDecoder: new (
    label: string,
    options: { fatal: boolean },
  ) => { decode(bytes: Uint8Array): string };
}
const platform = globalThis as unknown as Platform;

const BLOCK_ID = /(?:^|\s)\^([A-Za-z0-9-]+)\s*$/;
const keyOf = (kind: RecordReference["kind"], id: string) => `${kind}:${id}`;
const digestOf = async (bytes: Uint8Array) => `sha256:${await sha256Hex(bytes)}`;

/**
 * The records and blocks in one note: its frontmatter `id`, and each `^id` with the paragraph or
 * callout it ends. A block's digest covers only its own lines, so editing elsewhere in the note
 * leaves it unchanged.
 */
export async function recordsInNote(path: string, bytes: Uint8Array): Promise<RecordLocation[]> {
  let content: string;
  try {
    content = new platform.TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return [];
  }
  const found: RecordLocation[] = [];
  const { fields, bodyLine } = parseFrontmatter(content);
  const field = fields.get("id");
  const id = text(field);
  if (field && id && /^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(id)) {
    found.push({ kind: "record", id, path, line: field.line, digest: await digestOf(bytes) });
  }
  const lines = content.split("\n").map((line) => line.replace(/\r$/, ""));
  for (const prose of proseLines(content)) {
    if (prose.line < bodyLine) continue;
    const match = BLOCK_ID.exec(prose.text);
    if (!match?.[1]) continue;
    // The block: the run of non-blank lines that ends here, back to a blank line or the body's start.
    let start = prose.line;
    while (start - 1 >= bodyLine && (lines[start - 2] ?? "").trim() !== "") start--;
    const block = lines.slice(start - 1, prose.line).join("\n");
    found.push({
      kind: "block",
      id: match[1],
      path,
      line: prose.line,
      digest: await digestOf(new platform.TextEncoder().encode(block)),
    });
  }
  return found;
}

/** Reads every note in a case through its source (list and read only) and indexes its ids. */
export async function readRecordTable(namespace: string, source: CaseSource): Promise<RecordTable> {
  const entries = await source.list();
  const notes: { path: string; bytes: Uint8Array }[] = [];
  for (const entry of entries) {
    if (entry.kind === "file" && /\.(md|markdown)$/i.test(entry.path))
      notes.push({ path: entry.path, bytes: await source.read(entry.path) });
  }
  return recordTable(namespace, notes);
}

/** Indexes the ids in notes given as bytes. */
export async function recordTable(
  namespace: string,
  notes: Iterable<{ path: string; bytes: Uint8Array }>,
): Promise<RecordTable> {
  const locations = new Map<string, RecordLocation[]>();
  for (const { path, bytes } of notes) {
    for (const location of await recordsInNote(path, bytes)) {
      const key = keyOf(location.kind, location.id);
      const list = locations.get(key) ?? [];
      list.push(location);
      locations.set(key, list);
    }
  }
  for (const list of locations.values())
    list.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line));
  return { namespace, locations };
}

/** What a reference points at in this case, never a guess. */
export function resolveReference(table: RecordTable, reference: RecordReference): Resolution {
  if (reference.namespace !== table.namespace)
    return { status: "other-case", namespace: reference.namespace };
  const candidates = table.locations.get(keyOf(reference.kind, reference.id)) ?? [];
  const [location] = candidates;
  if (!location) return { status: "missing" };
  if (candidates.length > 1) return { status: "collision", candidates };
  if (reference.digest !== undefined && reference.digest !== location.digest)
    return { status: "changed", location, pinned: reference.digest };
  return { status: "found", location };
}

/** A reference to a location, pinned to what it says now. */
export const referenceTo = (namespace: string, location: RecordLocation): RecordReference => ({
  namespace,
  kind: location.kind,
  id: location.id,
  digest: location.digest,
});
