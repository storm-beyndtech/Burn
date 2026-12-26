import type { CaseIndex, GraphEdge } from "@burn/case-model";
import { type Job, jobsOf } from "../../projections/jobs";
import type { TimelineEvent } from "../../projections/timeline";

/**
 * BW-06-55: the wallets of the case in time. Each has one line from its first transfer to its last,
 * and the lines stand in the order the wallets appear, so who paid whom first reads down the view.
 */

export type Moved = Extract<GraphEdge, { kind: "funds" }>["amount"];

/** One transfer as a wallet's lane has it. */
export interface Move {
  time: number;
  side: "received" | "sent";
  look: "money" | "reported" | "dust";
  amount: Moved;
}

export interface WalletLane {
  id: string;
  /** In time order. */
  moves: readonly Move[];
  /** The first and last time money moved, reported or not. Dust starts nothing. */
  first: number;
  last: number;
  /** The case gives only the day of that time. */
  firstDay: boolean;
  lastDay: boolean;
  received: number;
  sent: number;
  /** Who its first money came from, and when. */
  funded: { by: string; time: number } | null;
}

/** Every wallet that moved money at a known time, the busiest first. `transfers` are in time order. */
export function walletLanes(index: CaseIndex, transfers: readonly TimelineEvent[]): WalletLane[] {
  type Open = { -readonly [Key in keyof WalletLane]: WalletLane[Key] } & { moves: Move[] };
  const lanes = new Map<string, Open>();
  for (const { id, time, day, reported, dust } of transfers) {
    if (!index.graph.hasEdge(id)) continue;
    const edge = index.graph.getEdgeAttributes(id);
    if (edge.kind !== "funds") continue;
    const look = dust ? "dust" : reported ? "reported" : "money";
    for (const side of ["sent", "received"] as const) {
      const wallet = side === "sent" ? edge.from : edge.to;
      let own = lanes.get(wallet);
      if (!own) {
        own = {
          id: wallet,
          moves: [],
          first: Number.NaN,
          last: Number.NaN,
          firstDay: false,
          lastDay: false,
          received: 0,
          sent: 0,
          funded: null,
        };
        lanes.set(wallet, own);
      }
      own.moves.push({ time, side, look, amount: edge.amount });
      if (look === "dust") continue;
      own[side] += 1;
      if (Number.isNaN(own.first)) {
        own.first = time;
        own.firstDay = day !== undefined;
      }
      own.last = time;
      own.lastDay = day !== undefined;
      if (side === "received" && own.funded === null && edge.from !== wallet)
        own.funded = { by: edge.from, time };
    }
  }
  return [...lanes.values()]
    .filter((lane) => lane.received + lane.sent > 0)
    .sort((a, b) => b.received + b.sent - (a.received + a.sent) || (a.id < b.id ? -1 : 1));
}

/** The lanes there is room for: what is selected, then the busiest, in the order they appear. */
export function pickLanes(
  lanes: readonly WalletLane[],
  room: number,
  selected: ReadonlySet<string>,
): WalletLane[] {
  if (room <= 0) return [];
  const asked = lanes.filter(({ id }) => selected.has(id));
  const rest = lanes.filter(({ id }) => !selected.has(id));
  return [...asked, ...rest]
    .slice(0, room)
    .sort((a, b) => a.first - b.first || (a.id < b.id ? -1 : 1));
}

export const assetOf = ({ chain, asset, decimals }: Moved) => `${chain}:${asset}:${decimals}`;

/** A bar is full at the amount this share of the transfers stay under, so one giant can't flatten the rest. */
const FULL_AT = 0.95;

/** The amount of each asset that fills a bar, among the lanes shown. */
export function fullAt(lanes: readonly WalletLane[]): Map<string, number> {
  const amounts = new Map<string, number[]>();
  for (const { moves } of lanes)
    for (const { look, amount } of moves) {
      if (look === "dust") continue;
      const key = assetOf(amount);
      const all = amounts.get(key);
      if (all) all.push(Number(amount.units));
      else amounts.set(key, [Number(amount.units)]);
    }
  return new Map(
    [...amounts].map(([key, all]) => {
      all.sort((a, b) => a - b);
      return [key, all[Math.ceil(all.length * FULL_AT) - 1] ?? 0];
    }),
  );
}

/**
 * How tall a transfer stands, 0 to 1: the root of its share of a full bar of its own asset, so a
 * small one still shows. Amounts of two assets are never set against each other.
 */
export function heightOf({ amount }: Move, full: ReadonlyMap<string, number>): number {
  const top = full.get(assetOf(amount)) ?? 0;
  return top > 0 ? Math.min(1, Math.sqrt(Number(amount.units) / top)) : 0;
}

/** Each wallet's job as the map gives it: from every transfer of the case, dated or not. */
export function jobsIn(index: CaseIndex, ids: readonly string[]): Map<string, Job> {
  const links: { from: string; to: string; dust: boolean }[] = [];
  index.graph.forEachEdge((_id, edge, from, to) => {
    if (edge.kind === "funds") links.push({ from, to, dust: edge.dust === true });
  });
  return jobsOf(ids, links);
}
