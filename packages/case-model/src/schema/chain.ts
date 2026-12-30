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
 * The EVM chains a case can name (ADR-046). They are read from an import; fetching from them and
 * `burn verify` against them wait for the EVM adapter (ADR-028, M12).
 */
export const EvmChain = z.enum(["ethereum", "base", "optimism"]);
export type EvmChain = z.infer<typeof EvmChain>;

/** The chains a case can hold. Solana is the first, and the only one with an adapter. */
export const Chain = z.enum(["solana", "ethereum", "base", "optimism"]);
export type Chain = z.infer<typeof Chain>;

/** Each EVM chain's id (EIP-155), as wallets and explorers number them. */
export const EVM_CHAIN_ID: Readonly<Record<EvmChain, number>> = {
  ethereum: 1,
  base: 8453,
  optimism: 10,
};

export const CHAIN_NAME: Readonly<Record<Chain, string>> = {
  solana: "Solana",
  ethereum: "Ethereum",
  base: "Base",
  optimism: "Optimism",
};

const CHAIN_BY_ID = new Map<string, Chain>(
  EvmChain.options.map((chain) => [`eip155:${EVM_CHAIN_ID[chain]}`, chain]),
);

/** The chain a file names: `base`, or its CAIP-2 id `eip155:8453`. Undefined for any other. */
export function readChain(written: string): Chain | undefined {
  const name = written.trim().toLowerCase();
  const chain = Chain.safeParse(name);
  return chain.success ? chain.data : CHAIN_BY_ID.get(name);
}

/** An EVM address: 20 bytes, hex. Read in any case, as checksums mix it, and kept lowercase. */
export const EvmAddress = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$/, "must be an EVM address (0x and 20 bytes)")
  .toLowerCase();

/** An EVM transaction hash: 32 bytes, hex, kept lowercase. */
export const EvmTxHash = z
  .string()
  .regex(/^0x[0-9a-fA-F]{64}$/, "must be an EVM transaction hash (0x and 32 bytes)")
  .toLowerCase();

/** An address or a transaction on any chain a case can hold; its chain says which form is right. */
export const ChainAddress = z.union([SolanaAddress, EvmAddress]);
export const TransactionId = z.union([SolanaSignature, EvmTxHash]);

/** Whether an address, or a transaction, is written as its chain writes them. */
export const addressFits = (chain: Chain, address: string) =>
  (chain === "solana" ? SolanaAddress : EvmAddress).safeParse(address).success;
export const transactionFits = (chain: Chain, id: string) =>
  (chain === "solana" ? SolanaSignature : EvmTxHash).safeParse(id).success;

/**
 * A chain key as the case holds it: EVM hex in lowercase, with or without the chain in front
 * (`base:0x…`), so one address written two ways is one address. Anything else is left as written.
 */
export const chainKey = (text: string) =>
  /^(?:[a-z]+:)?0x[0-9a-f]+$/i.test(text) ? text.toLowerCase() : text;

/**
 * A token by its ticker, for a source that names it but not its contract. It says less than a
 * contract does, so it never stands for one: the two are different assets.
 */
export const Ticker = z.string().regex(/^[A-Za-z0-9$][A-Za-z0-9.$_+-]{0,31}$/, "must be a ticker");

const SolanaAmount = z.strictObject({
  chain: z.literal("solana"),
  asset: z.union([z.literal("SOL"), SolanaAddress]),
  units: z.bigint().nonnegative(),
});
const EvmAmount = z.strictObject({
  chain: EvmChain,
  /** `ETH` for the chain's own coin, a token's contract, or its ticker when that is all there is. */
  asset: z.union([EvmAddress, Ticker]),
  units: z.bigint().nonnegative(),
});

/**
 * An amount with its chain and asset (ADR-021 as amended by ADR-028). `units`
 * is a bigint in the asset's smallest unit: lamports for SOL, wei for ETH, the token's own base
 * units for a token. Never a float.
 */
export const Amount = z.discriminatedUnion("chain", [SolanaAmount, EvmAmount]);
export type Amount = z.infer<typeof Amount>;

/** An amount a transfer moved, with where its point goes. */
const decimals = z.number().int().min(0).max(30);
export const MovedAmount = z.discriminatedUnion("chain", [
  SolanaAmount.extend({ decimals }),
  EvmAmount.extend({
    decimals,
    /** The ticker the source gives beside a contract, to read it by. */
    symbol: Ticker.optional(),
    /**
     * The source gives the figure a reader sees, `5 TAOT`, and not the token's decimals: `units`
     * and `decimals` hold that figure as written, and aren't base units (ADR-046).
     */
    displayed: z.literal(true).optional(),
  }),
]);
export type MovedAmount = z.infer<typeof MovedAmount>;

/**
 * What an amount is of, the same for two amounts only when they may be added or compared. A figure
 * given as read (`5 TAOT`) goes with the others given so, however many places each was written
 * with, and never with one in base units.
 */
export const assetKey = (amount: MovedAmount): string =>
  `${amount.chain}:${amount.asset}:${"displayed" in amount && amount.displayed ? "as read" : amount.decimals}`;

/** The most places an amount can have, so any two of one asset can be set side by side. */
export const MOST_PLACES = 30;

/** An amount's units with its point `places` from the right: exact, for `places` no fewer than its own. */
export const unitsAt = (
  { units, decimals: own }: { units: bigint; decimals: number },
  places: number = MOST_PLACES,
): bigint => units * 10n ** BigInt(places - own);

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
  z.discriminatedUnion("chain", [
    SolanaAmount.extend({ units: DecimalUnits }),
    EvmAmount.extend({ units: DecimalUnits }),
  ]),
  Amount,
  {
    decode: (record) => ({ ...record, units: BigInt(record.units) }),
    encode: (amount) => ({ ...amount, units: amount.units.toString() }),
  },
);
