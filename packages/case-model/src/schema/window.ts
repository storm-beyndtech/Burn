import { z } from "zod";
import { Chain } from "./chain";
import { Text, Timestamp } from "./primitives";
import { Sha256Digest } from "./receipt";

/**
 * A window's files (ADR-053): every transfer between two slots, as `burn fetch --from --to` writes
 * them to `windows/<network>-<from>-<to>/`. The Rust core writes them; nothing in the app edits
 * them. The transfers themselves are in `blocks/<slot>.csv`.
 */

const Slot = z.string().regex(/^(0|[1-9][0-9]*)$/, "must be a slot as a decimal string");
const Count = z.number().int().min(0);

const header = {
  version: z.literal(1),
  chain: Chain.extract(["solana"]),
  network: Text,
  finality: Text,
};

/** A block, and the block it was built on: the slots between the two were skipped. */
const link = {
  slot: Slot,
  hash: Text,
  parent: z.strictObject({ slot: Slot, hash: Text }),
  time: Timestamp.nullable(),
};

/** `blocks/<slot>.json`: what a window keeps about one block, beside its table. */
export const WindowBlock = z.strictObject({
  ...header,
  ...link,
  transactions: Count,
  failed: Count,
  /** Rows in the block's table. */
  transfers: Count,
  /** Successful transactions that couldn't be decoded: none of their transfers is in the table. */
  undecoded: z.array(z.strictObject({ signature: Text, why: Text })),
  /** Successful transactions that also moved SOL with no transfer stated. */
  unstated: Count,
  decoder: Text,
  /** SHA-256 of the table. */
  table: Sha256Digest,
  /** The digest of the read the table was made from. Its answer isn't kept. */
  read: Sha256Digest,
  fetchedAt: Timestamp,
});
export type WindowBlock = z.infer<typeof WindowBlock>;

const Bound = z.strictObject({
  slot: Slot,
  /** The time that was asked for, when it wasn't a slot. */
  time: Timestamp.nullable(),
  /** The headers on either side of that time. */
  receipts: z.array(Sha256Digest),
});

/** `window.json`: what was asked for, and what each part of it is. Bounds are half-open. */
export const WindowSummary = z.strictObject({
  ...header,
  from: Bound,
  to: Bound,
  /** The first block at or after the end. It settles the window's last slots. */
  closedBy: z.strictObject({ ...link, receipt: Sha256Digest }).nullable(),
  slots: z.strictObject({ asked: Count, read: Count, skipped: Count, notRead: Count }),
  /** Unbroken runs of slots that were read or proved empty, and the time each is certain for. */
  settled: z.array(
    z.strictObject({
      from: Slot,
      to: Slot,
      fromTime: Timestamp.nullable(),
      toTime: Timestamp.nullable(),
    }),
  ),
  /** Slots nothing is known about, and why. Never the same as empty. */
  gaps: z.array(z.strictObject({ from: Slot, to: Slot, why: Text })),
  transactions: Count,
  failed: Count,
  transfers: Count,
  undecoded: Count,
  unstated: Count,
});
export type WindowSummary = z.infer<typeof WindowSummary>;
