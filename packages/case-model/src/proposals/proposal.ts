import { z } from "zod";
import { SolanaAddress } from "../schema/chain";
import { Confidence, RelativePath, Text, Timestamp } from "../schema/primitives";
import { Sha256Digest } from "../schema/receipt";

/** A proposal's id is also a file name, so it only has letters, digits and hyphens. */
export const ProposalId = z
  .string()
  .regex(/^PRP-[A-Za-z0-9-]{1,80}$/, "must be PRP- and letters, digits or hyphens");

/**
 * `proposals/<id>.json`: a finding an agent left for a person to accept or reject (ADR-020,
 * ADR-026). `burn-mcp` writes it once. Its tier can't be observed: only a chain read is.
 */
export const Proposal = z.strictObject({
  version: z.literal(1),
  id: ProposalId,
  /** The agent run that made it, as `agent-runs.jsonl` names it. */
  run: Text,
  tier: z.enum(["derived", "hypothesis"]),
  /** The agent's own words, which can repeat text from the chain. */
  statement: Text,
  confidence: Confidence,
  /** The addresses it's about. */
  subjects: z.array(SolanaAddress),
  /** The chain reads it rests on. */
  receipts: z.array(Sha256Digest).min(1),
  createdAt: Timestamp,
});
export type Proposal = z.infer<typeof Proposal>;

/** `proposals/<id>.review.json`: what a person decided. Written once, by the app. */
export const ProposalReview = z.strictObject({
  version: z.literal(1),
  proposal: ProposalId,
  run: Text,
  decision: z.enum(["accepted", "rejected"]),
  at: Timestamp,
  reason: Text.nullable(),
  /** The note an accepted proposal became. */
  record: RelativePath.nullable(),
});
export type ProposalReview = z.infer<typeof ProposalReview>;
