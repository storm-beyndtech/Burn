import { z } from "zod";

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

const DIGIT = new Int8Array(128).fill(-1);
for (const [index, char] of [...BASE58_ALPHABET].entries()) DIGIT[char.charCodeAt(0)] = index;

/**
 * The number of bytes a base58 string decodes to, or -1 when it isn't base58. Leading `1`s are
 * leading zero bytes, as in Bitcoin and Solana base58. Decodes into a byte array (no BigInt), so
 * checking tens of thousands of signatures stays fast.
 */
export function base58ByteLength(text: string): number {
  let zeros = 0;
  while (zeros < text.length && text.charCodeAt(zeros) === 49) zeros++;
  const bytes = new Uint8Array(text.length);
  let length = 0;
  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at);
    let carry = code < 128 ? (DIGIT[code] ?? -1) : -1;
    if (carry < 0) return -1;
    if (at < zeros) continue;
    for (let index = 0; index < length; index++) {
      carry += (bytes[index] ?? 0) * 58;
      bytes[index] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes[length++] = carry & 0xff;
      carry >>= 8;
    }
  }
  return text.length === 0 ? -1 : zeros + length;
}

/**
 * The alphabet and length range are a pattern, which the case-format JSON Schema carries too; the
 * exact decoded length is a zod-only rule (ADR-029).
 */
const base58Of = (bytes: number, length: string, what: string) =>
  z
    .string()
    .regex(new RegExp(`^[1-9A-HJ-NP-Za-km-z]{${length}}$`), `must be a base58 ${what}`)
    .refine((text) => base58ByteLength(text) === bytes, `must be a base58 ${what}`);

/** A Solana public key: a wallet, a token mint or a program. 32 bytes, base58. */
export const SolanaAddress = base58Of(32, "32,44", "Solana address (32 bytes)");

/** A Solana transaction signature. 64 bytes, base58. */
export const SolanaSignature = base58Of(64, "64,88", "Solana signature (64 bytes)");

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

/**
 * A decimal amount as a case writes it (`0.918524820` SOL) in exact base units (918524820
 * lamports), with no floating point on the way. Undefined when it isn't a plain decimal or has more
 * places than the asset's `decimals`; a sign is dropped, because the columns around it give the
 * direction.
 */
export function decimalToUnits(value: string, decimals: number): bigint | undefined {
  const match = /^[+-]?(\d+)(?:\.(\d*))?$/.exec(value.trim());
  if (!match) return undefined;
  const fraction = (match[2] ?? "").replace(/0+$/, "");
  if (fraction.length > decimals) return undefined;
  return (
    BigInt(match[1] ?? "0") * 10n ** BigInt(decimals) +
    BigInt(fraction.padEnd(decimals, "0") || "0")
  );
}

/** Base units as written in a file: a whole number in decimal, no sign, no leading zeros. */
export const DecimalUnits = z.string().regex(/^(?:0|[1-9][0-9]*)$/, "must be whole base units");

/**
 * An amount as written in a case file (ADR-029): `units` is a decimal string, because JSON numbers
 * lose precision above 2^53. Decoding gives an `Amount` with a bigint; encoding writes it back.
 */
export const AmountRecord = z.codec(
  z.strictObject({
    chain: z.literal("solana"),
    asset: z.union([z.literal("SOL"), SolanaAddress]),
    units: DecimalUnits,
  }),
  Amount,
  {
    decode: (record) => ({ ...record, units: BigInt(record.units) }),
    encode: (amount) => ({ ...amount, units: amount.units.toString() }),
  },
);
