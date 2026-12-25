import { z } from "zod";
import { Chain } from "./chain";
import { Text, Timestamp } from "./primitives";

/** A SHA-256 digest as Burn writes it: `sha256:` and 64 lowercase hex digits. */
export const Sha256Digest = z
  .string()
  .regex(/^sha256:[0-9a-f]{64}$/, "must be sha256: and 64 lowercase hex digits");

/** A whole number as a decimal string, so u64 slots and blocks survive JSON (ADR-029). */
const DecimalUnsigned = z
  .string()
  .regex(/^(0|[1-9][0-9]*)$/, "must be a whole number as a decimal string");

/** The chains Burn can read for itself: a receipt from any other needs its adapter first (M12). */
const AdapterChain = Chain.extract(["solana"]);

/**
 * One chain read (ADR-025), as `receipts/<digest>.json` in a case folder (ADR-042). The response
 * bytes sit beside it in `<digest>.response.json`, exactly as they arrived. The Rust core writes
 * receipts; nothing in the app edits them.
 */
export const Receipt = z.strictObject({
  version: z.literal(1),
  chain: AdapterChain,
  /** The Solana cluster or EVM chain id. */
  network: Text,
  method: Text,
  /** The JSON-RPC params, as sent. */
  params: z.array(z.unknown()),
  finality: Text,
  /** The slot or block the read is pinned to, when it has one. */
  anchor: z
    .strictObject({
      number: DecimalUnsigned,
      hash: Text.nullable(),
    })
    .nullable(),
  fetchedAt: Timestamp,
  rules: z.literal("burn-canonical/1"),
  requestKey: Sha256Digest,
  digest: Sha256Digest,
  rawDigest: Sha256Digest,
});
export type Receipt = z.infer<typeof Receipt>;
