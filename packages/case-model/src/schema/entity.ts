import { z } from "zod";
import { SolanaAddress, SolanaSignature } from "./chain";
import { Text, Timestamp } from "./primitives";

const seen = {
  id: Text,
  chain: z.literal("solana"),
  label: Text.optional(),
  firstSeen: Timestamp.optional(),
  lastSeen: Timestamp.optional(),
};

/**
 * Something on chain (ADR-021). Wallets, tokens and programs are addressed by
 * a 32-byte public key; a transaction by its 64-byte signature.
 */
export const Entity = z
  .discriminatedUnion("kind", [
    z.strictObject({ ...seen, kind: z.literal("wallet"), address: SolanaAddress }),
    z.strictObject({ ...seen, kind: z.literal("token"), address: SolanaAddress }),
    z.strictObject({ ...seen, kind: z.literal("program"), address: SolanaAddress }),
    z.strictObject({ ...seen, kind: z.literal("tx"), address: SolanaSignature }),
  ])
  .refine(
    (entity) =>
      entity.firstSeen === undefined ||
      entity.lastSeen === undefined ||
      Date.parse(entity.firstSeen) <= Date.parse(entity.lastSeen),
    { message: "lastSeen must not be before firstSeen", path: ["lastSeen"] },
  );
export type Entity = z.infer<typeof Entity>;
