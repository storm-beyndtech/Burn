import { z } from "zod";
import { Text } from "./primitives";
import { Sha256Digest } from "./receipt";

/**
 * A reference to a case record that survives its file moving (ADR-032): the case's namespace and
 * the record's durable id, optionally pinned to the digest of the content it cited.
 *
 * - `kind: "record"` names a record by its frontmatter `id` (`OBS-001`, `HYP-002`, `TX-001`).
 * - `kind: "block"` names a block by its `^id` (`clm-003`), for a note that has no record id.
 *
 * ADR-031's path-based graph ids stay as local handles; this is what gets written down.
 */
export const RecordReference = z.strictObject({
  namespace: Text,
  kind: z.enum(["record", "block"]),
  id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]*$/, "must be a record or block id"),
  /** The content cited: the record's file bytes, or the block's lines. */
  digest: Sha256Digest.optional(),
});
export type RecordReference = z.infer<typeof RecordReference>;
