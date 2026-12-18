import { z } from "zod";
import { Sha256Hex, Text, Tier } from "./primitives";

/**
 * The prepared-case v2 files as the fork writes them (BURN-CASE-FORMAT.md,
 * burn-release c586911). The rules match the fork's reader, `vault.js`, with
 * one addition: unknown fields are refused instead of ignored, so nothing is
 * dropped quietly (ADR-021).
 */
export const PreparedCaseV2Manifest = z.strictObject({
  version: z.literal(2),
  id: Text,
  revision: Text,
  sha256: Sha256Hex,
});
export type PreparedCaseV2Manifest = z.infer<typeof PreparedCaseV2Manifest>;

export const PreparedCaseV2Record = z.strictObject({
  id: Text,
  title: Text,
  source: Text,
  excerpt: Text.optional(),
});
export type PreparedCaseV2Record = z.infer<typeof PreparedCaseV2Record>;

export const PreparedCaseV2Claim = z.strictObject({
  id: Text,
  statement: Text,
  scope: Text,
  level: Tier,
  citations: z.array(Text),
  correction: Text.optional(),
});
export type PreparedCaseV2Claim = z.infer<typeof PreparedCaseV2Claim>;

const unique = (ids: string[]) => new Set(ids).size === ids.length;

export const PreparedCaseV2Evidence = z
  .strictObject({
    records: z.array(PreparedCaseV2Record),
    claims: z.array(PreparedCaseV2Claim).min(1),
  })
  .refine((evidence) => unique(evidence.records.map((record) => record.id)), {
    message: "record ids must be unique",
    path: ["records"],
  })
  .refine((evidence) => unique(evidence.claims.map((claim) => claim.id)), {
    message: "claim ids must be unique",
    path: ["claims"],
  });
export type PreparedCaseV2Evidence = z.infer<typeof PreparedCaseV2Evidence>;
