import type { Chain } from "../schema/chain";

/**
 * Contracts the pattern rules know by address, each on its own chain (ADR-050). The same address on
 * another chain is another contract, so it is never matched there. An address here is a shared
 * service: many unrelated people use it, and using it links none of them.
 */
export interface MixerAddress {
  chain: Chain;
  address: string;
  mixer: string;
  /** A pool takes one size only; the router passes a deposit on to the pool of its size. */
  role: "router" | "pool";
  /** The size a pool takes, in the chain's own coin. */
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
];

/** Contracts that turn a chain's coin into a token and back. */
export const WRAPPED_COINS: readonly { chain: Chain; address: string }[] = [
  { chain: "ethereum", address: "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2" },
];

const key = (chain: Chain, address: string) => `${chain}:${address}`;
const mixers = new Map(MIXER_ADDRESSES.map((each) => [key(each.chain, each.address), each]));
const wrappers = new Set(WRAPPED_COINS.map((each) => key(each.chain, each.address)));

/** The mixer an address belongs to on its own chain; undefined for any other address. */
export const mixerAt = (chain: Chain, address: string) => mixers.get(key(chain, address));
export const isWrappedCoin = (chain: Chain, address: string) => wrappers.has(key(chain, address));

/** The sizes a mixer's pools take on a chain, largest first. */
export const denominationsOf = (chain: Chain, mixer: string): string[] =>
  MIXER_ADDRESSES.flatMap((each) =>
    each.chain === chain && each.mixer === mixer && each.denomination ? [each.denomination] : [],
  ).sort((a, b) => Number(b) - Number(a));
