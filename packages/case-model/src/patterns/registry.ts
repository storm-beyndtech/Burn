import type { Chain } from "../schema/chain";

/**
 * Contracts the pattern rules know by address, each on its own chain (ADR-050, ADR-051). The same address on
 * another chain is another contract, so it is never matched there. An address here is a shared
 * service: many unrelated people use it, and using it links none of them.
 */
export interface MixerAddress {
  chain: Chain;
  address: string;
  mixer: string;
  /** A pool takes one size only; the router passes a deposit on to the pool of its size. */
  role: "router" | "pool";
  /** The size a pool takes, in the chain's own coin. One without takes any. */
  denomination?: string;
}

const TORNADO = { chain: "ethereum", mixer: "Tornado Cash" } as const;

export const MIXER_ADDRESSES: readonly MixerAddress[] = [
  { ...TORNADO, role: "router", address: "0xd90e2f925da726b50c4ed8d0fb90ad053324f31b" },
  {
    ...TORNADO,
    role: "pool",
    address: "0x12d66f87a04a9e220743712ce6d9bb1b5616b8fc",
    denomination: "0.1",
  },
  {
    ...TORNADO,
    role: "pool",
    address: "0x47ce0c6ed5b0ce3d3a51fdb1c52dc66a7c3c2936",
    denomination: "1",
  },
  {
    ...TORNADO,
    role: "pool",
    address: "0x910cbd523d972eb0a6f4cae4618ad62622b39dbf",
    denomination: "10",
  },
  {
    ...TORNADO,
    role: "pool",
    address: "0xa160cdab225685da1d56aa342ad8841c3b53f291",
    denomination: "100",
  },
  // Privacy Cash holds everyone's SOL in one account and takes any amount. The account is the one its
  // program (9fhQBbumKEFuXtMBDw8AaQyAjCorLGJQiS3skWZdQyQD) derives from the seed "tree_token", as
  // its public documents describe it.
  {
    chain: "solana",
    mixer: "Privacy Cash",
    role: "pool",
    address: "4AV2Qzp3N4c9RfzyEbNZs2wqWfW4EwKnnxFAZCndvfGh",
  },
];

/** Contracts that turn a chain's coin into a token and back. */
export const WRAPPED_COINS: readonly { chain: Chain; address: string }[] = [
  { chain: "ethereum", address: "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2" },
];

/**
 * Tokens the rules know by contract, as their issuers list them. A token's name is whatever its maker
 * wrote, so any other contract that says USDC is only a contract that says USDC.
 */
export const KNOWN_TOKENS: readonly { chain: Chain; address: string; symbol: string }[] = [
  { chain: "ethereum", address: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48", symbol: "USDC" },
  { chain: "base", address: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", symbol: "USDC" },
  { chain: "optimism", address: "0x0b2c639c533813f4aa9d7837caf62653d097ff85", symbol: "USDC" },
  { chain: "solana", address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", symbol: "USDC" },
  { chain: "ethereum", address: "0xdac17f958d2ee523a2206206994597c13d831ec7", symbol: "USDT" },
  { chain: "solana", address: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", symbol: "USDT" },
  { chain: "ethereum", address: "0x6b175474e89094c44da98b954eedeac495271d0f", symbol: "DAI" },
  { chain: "ethereum", address: "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2", symbol: "WETH" },
];

const key = (chain: Chain, address: string) => `${chain}:${address}`;
const mixers = new Map(MIXER_ADDRESSES.map((each) => [key(each.chain, each.address), each]));
const tokens = new Map(KNOWN_TOKENS.map((each) => [key(each.chain, each.address), each.symbol]));
const wrappers = new Set(WRAPPED_COINS.map((each) => key(each.chain, each.address)));

/** The mixer an address belongs to on its own chain; undefined for any other address. */
export const mixerAt = (chain: Chain, address: string) => mixers.get(key(chain, address));
export const isWrappedCoin = (chain: Chain, address: string) => wrappers.has(key(chain, address));

/** What a known token is called; undefined for any other contract, whatever it calls itself. */
export const knownToken = (chain: Chain, address: string) => tokens.get(key(chain, address));

/** The sizes a mixer's pools take on a chain, largest first. */
export const denominationsOf = (chain: Chain, mixer: string): string[] =>
  MIXER_ADDRESSES.flatMap((each) =>
    each.chain === chain && each.mixer === mixer && each.denomination ? [each.denomination] : [],
  ).sort((a, b) => Number(b) - Number(a));
