import { z } from "zod";

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/**
 * The number of bytes a base58 string decodes to, or -1 when it isn't base58.
 * Leading `1`s are leading zero bytes, as in Bitcoin and Solana base58.
 */
export function base58ByteLength(text: string): number {
  if (!/^[1-9A-HJ-NP-Za-km-z]+$/.test(text)) return -1;
  let zeros = 0;
  while (text[zeros] === "1") zeros += 1;
  let value = 0n;
  for (const char of text.slice(zeros)) value = value * 58n + BigInt(BASE58_ALPHABET.indexOf(char));
  let bytes = 0;
  while (value > 0n) {
    value >>= 8n;
    bytes += 1;
  }
  return zeros + bytes;
}

const base58Of = (bytes: number, what: string) =>
  z.string().refine((text) => base58ByteLength(text) === bytes, `must be a base58 ${what}`);

/** A Solana public key: a wallet, a token mint or a program. 32 bytes, base58. */
export const SolanaAddress = base58Of(32, "Solana address (32 bytes)");

/** A Solana transaction signature. 64 bytes, base58. */
export const SolanaSignature = base58Of(64, "Solana signature (64 bytes)");

/**
 * The chains a case can hold. Solana is the first chain; Base joins with the
 * EVM adapter (ADR-028), and its 0x addresses and wei amounts with it.
 */
export const Chain = z.enum(["solana"]);
export type Chain = z.infer<typeof Chain>;

/**
 * An amount with its chain and asset (ADR-021 as amended by ADR-028). `units`
 * is a bigint in the asset's smallest unit: lamports for SOL, the mint's base
 * units for a token. Never a float.
 */
export const Amount = z.strictObject({
  chain: z.literal("solana"),
  asset: z.union([z.literal("SOL"), SolanaAddress]),
  units: z.bigint().nonnegative(),
});
export type Amount = z.infer<typeof Amount>;
