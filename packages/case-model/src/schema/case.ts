import { z } from "zod";
import { RelativePath, Sha256Hex, Text, Tier } from "./primitives";

/**
 * A case revision (ADR-021). `checksum` pins the exact bytes of one evidence
 * file; it says the bytes haven't changed, not that a finding is true.
 */
export const Case = z.strictObject({
  id: Text,
  title: Text,
  revision: Text,
  checksum: z.strictObject({
    algorithm: z.literal("sha256"),
    file: RelativePath,
    value: Sha256Hex,
  }),
  sourceFolders: z.array(RelativePath),
});
export type Case = z.infer<typeof Case>;

/** A source record: what was seen, where, and an optional excerpt of it. */
export const Observation = z.strictObject({
  id: Text,
  title: Text,
  source: Text,
  excerpt: Text.optional(),
});
export type Observation = z.infer<typeof Observation>;

/**
 * One citation from a claim to an observation, in citation order. A citation
 * to an observation the case doesn't hold stays as a `missing` citation, so the
 * gap is visible instead of dropped. Not a receipt: a receipt is ADR-025's
 * record of a chain read, which `burn verify` fetches again (ADR-031).
 */
export const Citation = z.strictObject({
  id: Text,
  claim: Text,
  observation: Text,
  position: z.number().int().nonnegative(),
  status: z.enum(["present", "missing"]),
});
export type Citation = z.infer<typeof Citation>;

/** A finding with its tier, scope and the observation ids it cites. */
export const Claim = z.strictObject({
  id: Text,
  statement: Text,
  scope: Text,
  level: Tier,
  citations: z.array(Text),
  correction: Text.optional(),
});
export type Claim = z.infer<typeof Claim>;
