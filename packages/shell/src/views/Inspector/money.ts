import {
  addressFits,
  assetKey,
  type CaseIndex,
  type GraphEdge,
  type IndexedNode,
  nodeId,
  unitsAt,
} from "@burn/case-model";
import type { FlowAmount } from "@burn/ui";
import type { Job } from "@burn/viz";

/** One side of a wallet's or a transaction's money, added up. */

export interface Party {
  node: string;
  /** Its name, or its address when the case gives it none. */
  name: string;
  address: boolean;
  job: Job | null;
  total: FlowAmount | null;
  transfers: number;
}

export interface Flow {
  transfers: number;
  /** The main asset's total: the chain's own coin when it moved, or the one that moved most often. */
  total: FlowAmount | null;
  /** How many other assets moved, which that total leaves out. */
  others: number;
  /** Transfers two files may both record, or disagree on: never added up (BW-04-15). */
  uncertain: number;
  /** Who with, the largest first. */
  parties: readonly Party[];
}

type Funds = Extract<GraphEdge, { kind: "funds" }>;
type Moved = Funds["amount"];
/** By asset. A figure given as read, `5 TAOT`, never adds to one in base units. */
type Sums = Map<string, { of: Moved; units: bigint; decimals: number; transfers: number }>;

const short = (address: string) => `${address.slice(0, 4)}…`;

/** What it is on the chain, whole. The case can name a signature or an address it doesn't hold. */
export function keyOf(node: IndexedNode): string | null {
  if ("address" in node) return node.address;
  if ("signature" in node) return node.signature;
  return node.kind === "unresolved" &&
    /^(?:[1-9A-HJ-NP-Za-km-z]{32,90}|(?:[a-z]+:)?0x(?:[0-9a-f]{40}|[0-9a-f]{64}))$/.test(
      node.target,
    )
    ? node.target
    : null;
}

/** A node's name; the index shortens an address that has none, and then the address is the name. */
export function nameOf(node: IndexedNode): { name: string; address: boolean } {
  const key = keyOf(node);
  return key !== null && (node.label.includes("…") || node.label === key)
    ? { name: key, address: true }
    : { name: node.label, address: false };
}

export function partyOf(index: CaseIndex, id: string, jobs: ReadonlyMap<string, Job>): Party {
  const node = index.graph.getNodeAttributes(id);
  return { node: id, ...nameOf(node), job: jobs.get(id) ?? null, total: null, transfers: 0 };
}

/** A chain's own coin. */
const isCoin = ({ chain, asset }: Moved) => asset === (chain === "solana" ? "SOL" : "ETH");

function add(sums: Sums, { amount }: Funds) {
  const key = assetKey(amount);
  const sum = sums.get(key) ?? { of: amount, units: 0n, decimals: 0, transfers: 0 };
  // `12.5` and `3.25` are the same asset, written with one place and with two.
  const decimals = Math.max(sum.decimals, amount.decimals);
  const units = unitsAt(sum, decimals) + unitsAt(amount, decimals);
  sums.set(key, { of: sum.of, units, decimals, transfers: sum.transfers + 1 });
}

const mainOf = (sums: Sums) =>
  [...sums].sort(
    ([a, x], [b, y]) =>
      Number(isCoin(y.of)) - Number(isCoin(x.of)) || y.transfers - x.transfers || (a < b ? -1 : 1),
  )[0]?.[0];

export function flowOf(
  index: CaseIndex,
  edges: readonly GraphEdge[],
  /** The end of a transfer the party is at. */
  end: "from" | "to",
  jobs: ReadonlyMap<string, Job>,
): Flow {
  const symbolOf = (amount: Moved) => {
    const { chain, asset } = amount;
    if ("symbol" in amount && amount.symbol !== undefined) return amount.symbol;
    // The coin, or a token the source gives only a ticker for.
    if (isCoin(amount) || !addressFits(chain, asset)) return asset;
    const id = nodeId.token(chain, asset);
    const label = index.graph.hasNode(id) ? index.graph.getNodeAttributes(id).label : asset;
    return label === asset || label.includes("…") ? short(asset) : label;
  };
  const amountOf = (sums: Sums, asset = mainOf(sums)): FlowAmount | null => {
    const sum = asset === undefined ? undefined : sums.get(asset);
    return sum ? { units: sum.units, decimals: sum.decimals, symbol: symbolOf(sum.of) } : null;
  };

  const all: Sums = new Map();
  const by = new Map<string, { sums: Sums; transfers: number }>();
  let transfers = 0;
  let uncertain = 0;
  for (const edge of edges) {
    if (edge.kind !== "funds") continue;
    transfers += 1;
    const party = by.get(edge[end]) ?? { sums: new Map(), transfers: 0 };
    by.set(edge[end], party);
    party.transfers += 1;
    if (edge.identity === "uncertain" || edge.identity === "conflict") {
      uncertain += 1;
      continue;
    }
    add(all, edge);
    add(party.sums, edge);
  }
  const main = mainOf(all);
  const weight = (id: string) => {
    const sum = main ? by.get(id)?.sums.get(main) : undefined;
    return sum ? unitsAt(sum) : 0n;
  };
  const parties = [...by]
    .map(([id, { sums, transfers: count }]) => ({
      ...partyOf(index, id, jobs),
      total: amountOf(sums, main && sums.has(main) ? main : undefined),
      transfers: count,
    }))
    .sort((a, b) => {
      const [x, y] = [weight(a.node), weight(b.node)];
      if (x !== y) return x > y ? -1 : 1;
      return b.transfers - a.transfers || (a.node < b.node ? -1 : 1);
    });
  return { transfers, total: amountOf(all), others: Math.max(0, all.size - 1), uncertain, parties };
}
