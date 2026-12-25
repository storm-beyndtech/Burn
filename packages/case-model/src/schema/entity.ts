import { z } from "zod";
import { EvmAddress, EvmChain, EvmTxHash, SolanaAddress, SolanaSignature } from "./chain";
import { Text, Timestamp } from "./primitives";

const seen = {
  id: Text,
  label: Text.optional(),
  firstSeen: Timestamp.optional(),
  lastSeen: Timestamp.optional(),
};

const onSolana = { ...seen, chain: z.literal("solana") };
const onEvm = { ...seen, chain: EvmChain };
/** One kind of thing on either form of chain: the chain says how its key is written. */
const either = <K extends "wallet" | "token" | "program">(kind: K) =>
  z.discriminatedUnion("chain", [
    z.strictObject({ ...onSolana, kind: z.literal(kind), address: SolanaAddress }),
    z.strictObject({ ...onEvm, kind: z.literal(kind), address: EvmAddress }),
  ]);

/**
 * Something on chain (ADR-021). On Solana wallets, tokens and programs are addressed by
 * a 32-byte public key and a transaction by its 64-byte signature; on an EVM chain by a 20-byte
 * address and a 32-byte hash (ADR-046).
 */
export const Entity = z
  .discriminatedUnion("kind", [
    either("wallet"),
    either("token"),
    either("program"),
    z.discriminatedUnion("chain", [
      z.strictObject({ ...onSolana, kind: z.literal("tx"), address: SolanaSignature }),
      z.strictObject({ ...onEvm, kind: z.literal("tx"), address: EvmTxHash }),
    ]),
  ])
  .refine(
    (entity) =>
      entity.firstSeen === undefined ||
      entity.lastSeen === undefined ||
      Date.parse(entity.firstSeen) <= Date.parse(entity.lastSeen),
    { message: "lastSeen must not be before firstSeen", path: ["lastSeen"] },
  );
export type Entity = z.infer<typeof Entity>;
