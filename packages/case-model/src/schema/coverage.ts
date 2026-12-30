import { z } from "zod";
import { Text, Timestamp } from "./primitives";
import { Sha256Digest } from "./receipt";

/**
 * What one dataset or request series covered (`CoverageRecord/v1`, ADR-032, BW-05-14). A case
 * that doesn't say what it covered has unknown coverage: finishing pagination proves only what
 * that provider method and account policy listed.
 *
 * Bounds are half-open, `[from, to)`, with their unit stated. Time bounds with no reliable slot
 * mapping stay time bounds. Credentials and cursors that hold secrets are never stored.
 */
export const CoverageRecord = z.strictObject({
  version: z.literal(1),
  /** The RPC method or export the rows came from, such as `getSignaturesForAddress`. */
  method: Text,
  network: Text,
  /** A sanitised provider name (`helius`, `public-rpc`), never a URL with a key. */
  provider: Text,
  scope: z.strictObject({
    /** The addresses whose history this covers, or `every` for a whole stretch of chain (ADR-053). */
    accounts: z.union([z.array(Text).min(1), z.literal("every")]),
    /** Whether the token accounts those addresses own were included. */
    tokenAccounts: z.enum(["included", "excluded", "unknown"]),
  }),
  interval: z.discriminatedUnion("unit", [
    z.strictObject({ unit: z.literal("time"), from: Timestamp, to: Timestamp }),
    z.strictObject({
      unit: z.literal("slot"),
      from: z.string().regex(/^(0|[1-9][0-9]*)$/),
      to: z.string().regex(/^(0|[1-9][0-9]*)$/),
    }),
  ]),
  commitment: Text,
  /** Whether paging reached the end of the interval, stopped early, or isn't known. */
  pagination: z.enum(["complete", "stopped", "unknown"]),
  /** Why paging stopped, when it did. */
  stopReason: z.enum(["budget", "pruned", "cursor-stalled", "error"]).optional(),
  decoder: z.strictObject({ name: Text, version: Text }).optional(),
  /** Rows left out, counted by reason. */
  skipped: z.array(z.strictObject({ reason: Text, count: z.number().int().min(1) })),
  /** The receipts the rows were read from. */
  receipts: z.array(Sha256Digest),
  capturedAt: Timestamp.optional(),
  /** The newest slot the capture had seen, as a decimal string. */
  slotWatermark: z
    .string()
    .regex(/^(0|[1-9][0-9]*)$/)
    .optional(),
});
export type CoverageRecord = z.infer<typeof CoverageRecord>;
