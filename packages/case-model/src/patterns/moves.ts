import type { CaseIndex } from "../graph/index";
import {
  type BridgeRecord,
  type FailedTransfer,
  type GraphEdgeOf,
  nodeId,
  type StatedBalance,
  type TransferEvent,
} from "../graph/types";
import { type Chain, decimalToUnits } from "../schema/chain";
import { isWrappedCoin, MIXER_ADDRESSES, mixerAt } from "./registry";
import type {
  PatternConfig,
  PatternFinding,
  PatternRule,
  PatternRuleId,
  PatternTotal,
} from "./types";

/**
 * A case's transfers as the pattern rules read them, and the one way a rule writes a finding down
 * (ADR-050). Every rule counts in whole units, takes transfers in one order, and says its times and
 * figures the same way.
 */

/** Each chain's own coin, as a transfer names it. */
export const COIN: Readonly<Record<Chain, string>> = {
  solana: "SOL",
  ethereum: "ETH",
  base: "ETH",
  optimism: "ETH",
};

/** Amounts compare at the most places an amount can have, so 1.0 at 1 place is 1 at 18. */
export const PLACES = 30;

export type Funds = GraphEdgeOf<"funds">;

/** One transfer as the rules read it. */
export interface Move {
  edge: string;
  /** Its identity across files (ADR-032), or its edge when the index gave none. */
  transfer: string;
  from: string;
  to: string;
  chain: Chain;
  asset: string;
  symbol: string;
  /** At `PLACES` places. */
  value: bigint;
  decimals: number;
  displayed: boolean;
  tx: string;
  ms: number;
  block: number | undefined;
  txIndex: number | undefined;
  nonce: number | undefined;
  event: TransferEvent | undefined;
  /** What the bridge or swap service it went through recorded with it (ADR-051). */
  bridge: BridgeRecord | undefined;
}

/** Why a wallet's transfers were left out of the rules. */
export interface LeftOut {
  undated: number;
  unsigned: number;
  uncertain: number;
}

export interface Wallet {
  id: string;
  chain: Chain;
  address: string;
  service: boolean;
  lookalike: boolean;
  ledgers: readonly string[];
  balances: readonly StatedBalance[];
  failed: readonly FailedTransfer[];
  in: Move[];
  out: Move[];
  /** Everything that changed what it held, what the lookalike filter set aside included. */
  all: Move[];
  leftOut: LeftOut;
}

export const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
export const sum = (moves: readonly Move[]) =>
  moves.reduce((total, { value }) => total + value, 0n);
export const seconds = (from: Move, to: Move) => (to.ms - from.ms) / 1000;
export const first = (moves: readonly Move[]) => moves[0] as Move;
export const last = (moves: readonly Move[]) => moves[moves.length - 1] as Move;

/** In the order they happened. Where the case can't say, by transaction, so it is always the same. */
export const inOrder = (a: Move, b: Move) =>
  a.ms - b.ms ||
  (a.block ?? -1) - (b.block ?? -1) ||
  (a.txIndex ?? -1) - (b.txIndex ?? -1) ||
  (a.nonce ?? -1) - (b.nonce ?? -1) ||
  byText(a.tx, b.tx) ||
  byText(a.transfer, b.transfer);

/** Whether the case says which of one wallet's two transfers came first. */
export const ordered = (a: Move, b: Move) => {
  if (a.ms !== b.ms) return true;
  const says = (x: number | undefined, y: number | undefined) =>
    x !== undefined && y !== undefined && x !== y;
  return says(a.block, b.block) || says(a.txIndex, b.txIndex) || says(a.nonce, b.nonce);
};

/** How long after, in the largest unit that says it well: `144 seconds`, `41 minutes`, `27 hours`. */
export function lag(from: Move, to: Move): string {
  const after = Math.floor(seconds(from, to));
  if (after < 180) return plural(after, "second");
  if (after < 180 * 60) return plural(Math.floor(after / 60), "minute");
  return after < 72 * 3600
    ? plural(Math.floor(after / 3600), "hour")
    : plural(Math.floor(after / 86_400), "day");
}

export const coin = (written: string) => decimalToUnits(written, PLACES) ?? 0n;
export const WHOLE = 10n ** BigInt(PLACES);
/** Whether some mixer the rules know takes this amount of the coin. */
export const isMixerSize = (value: bigint) =>
  MIXER_ADDRESSES.some(
    ({ denomination }) => denomination !== undefined && coin(denomination) === value,
  );

/** An amount in full, with its thousands marked and no zeros after its last digit. */
export function figure(value: bigint): string {
  const digits = value.toString().padStart(PLACES + 1, "0");
  const whole = digits.slice(0, -PLACES).replace(/\B(?=(\d{3})+$)/g, ",");
  const fraction = digits.slice(-PLACES).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

export const iso = (ms: number) => new Date(ms).toISOString().replace(".000Z", "Z");
export const clock = (ms: number) => iso(ms).replace("T", " ").replace("Z", "");
/** `between 2026-11-02 12:00:00 and 12:05:00 UTC`: the day once when it is the same day. */
export function between(from: number, to: number): string {
  if (from === to) return `at ${clock(from)} UTC`;
  const [start, end] = [clock(from), clock(to)];
  return `between ${start} and ${end.slice(0, 10) === start.slice(0, 10) ? end.slice(11) : end} UTC`;
}
export const count = (n: number) => n.toLocaleString("en-US");
export const plural = (n: number, word: string) => `${count(n)} ${word}${n === 1 ? "" : "s"}`;
export const listed = (parts: readonly string[]) =>
  parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;

/** Why a transfer has no place in an order, or null when it has one. */
export function unplaced(funds: Funds): keyof LeftOut | null {
  if (funds.tx === null) return "unsigned";
  if (funds.identity === "uncertain" || funds.identity === "conflict") return "uncertain";
  // A day is not a time: only a transfer seen at one moment has a place in an order.
  return funds.firstSeen !== null && funds.firstSeen === funds.lastSeen ? null : "undated";
}

/** A transfer that has a place in an order, as the rules read it. */
export function moveOf(edge: string, funds: Funds, from: string, to: string): Move {
  const { amount } = funds;
  return {
    edge,
    transfer: funds.transfer ?? edge,
    from,
    to,
    chain: amount.chain,
    asset: amount.asset,
    symbol: ("symbol" in amount && amount.symbol) || amount.asset,
    value: amount.units * 10n ** BigInt(PLACES - amount.decimals),
    decimals: amount.decimals,
    displayed: "displayed" in amount && amount.displayed === true,
    tx: funds.tx as string,
    ms: Date.parse(funds.firstSeen as string),
    block: funds.block,
    txIndex: funds.txIndex,
    nonce: funds.nonce,
    // What came out of a bridge arrived from one, whether or not the source calls it that.
    event: funds.event ?? (funds.bridge?.side === "out" ? "bridge_arrival" : undefined),
    bridge: funds.bridge,
  };
}

/** Whether a wallet's part, as the case gives it, is one of these. */
export const playsPart = (part: string | undefined, of: readonly string[]) =>
  part?.split(", ").some((each) => of.includes(each)) ?? false;

/**
 * The case's transfers on some chains, by wallet, without the ones a filter set aside: those change
 * what a wallet held and are money to no rule.
 */
export function readWallets(
  index: CaseIndex,
  config: PatternConfig,
  chains: ReadonlySet<Chain>,
  setAside: { has(edge: string): boolean },
): Map<string, Wallet> {
  const { graph } = index;
  const wallets = new Map<string, Wallet>();
  // A Solana desk has a hundred thousand transfers and often none to read: its wallets' ids say so.
  const starts = [...chains].map((chain) => nodeId.wallet(chain, ""));
  let any = false;
  for (const id of index.nodesByKind.get("wallet") ?? [])
    if (starts.some((start) => id.startsWith(start))) {
      any = true;
      break;
    }
  if (!any) return wallets;
  const walletOf = (id: string): Wallet | undefined => {
    const known = wallets.get(id);
    if (known) return known;
    const node = graph.getNodeAttributes(id);
    if (node.kind !== "wallet") return undefined;
    const made: Wallet = {
      id,
      chain: node.chain,
      address: node.address,
      service:
        mixerAt(node.chain, node.address) !== undefined ||
        isWrappedCoin(node.chain, node.address) ||
        playsPart(node.part, config.serviceParts),
      lookalike: playsPart(node.part, config.lookalikeParts),
      ledgers: node.ledgers ?? [],
      balances: node.balances ?? [],
      failed: node.failed ?? [],
      in: [],
      out: [],
      all: [],
      leftOut: { undated: 0, unsigned: 0, uncertain: 0 },
    };
    wallets.set(id, made);
    return made;
  };

  const moves: { move: Move; from: Wallet; to: Wallet }[] = [];
  const seen = new Set<string>();
  for (const id of index.edgesByKind.get("funds") ?? []) {
    const funds = graph.getEdgeAttributes(id) as Funds;
    if (!chains.has(funds.amount.chain)) continue;
    const from = walletOf(graph.source(id));
    const to = walletOf(graph.target(id));
    if (!from || !to || funds.amount.units === 0n) continue;
    const why = unplaced(funds);
    if (why !== null) {
      from.leftOut[why] += 1;
      if (to !== from) to.leftOut[why] += 1;
      continue;
    }
    const transfer = funds.transfer ?? id;
    if (seen.has(transfer)) continue;
    seen.add(transfer);
    moves.push({ from, to, move: moveOf(id, funds, from.id, to.id) });
  }
  moves.sort((a, b) => inOrder(a.move, b.move));
  for (const { move, from, to } of moves) {
    // What a wallet sends itself changes nothing it holds.
    if (from === to) continue;
    from.all.push(move);
    to.all.push(move);
    if (setAside.has(move.edge)) continue;
    from.out.push(move);
    to.in.push(move);
  }
  return wallets;
}

/** Writes findings down, each with its rule, what it cites and what was left out of it. */
export class Findings {
  readonly made: PatternFinding[] = [];
  readonly wallets: ReadonlyMap<string, Wallet>;
  readonly config: PatternConfig;
  private readonly rules: Readonly<Record<PatternRuleId, PatternRule>>;

  constructor(
    wallets: ReadonlyMap<string, Wallet>,
    config: PatternConfig,
    rules: Readonly<Record<PatternRuleId, PatternRule>>,
  ) {
    this.wallets = wallets;
    this.config = config;
    this.rules = rules;
  }

  /** A wallet, short. Two that copy each other read the same, so the lookalike rule writes both out. */
  name(id: string): string {
    const { address } = this.wallets.get(id) as Wallet;
    return `${address.slice(0, 6)}…${address.slice(-4)}`;
  }

  total(of: PatternTotal["of"], wallet: string, moves: readonly Move[]): PatternTotal {
    const { chain, asset, symbol } = first(moves);
    const decimals = Math.max(...moves.map((move) => move.decimals));
    const units = sum(moves) / 10n ** BigInt(PLACES - decimals);
    return { of, wallet, chain, asset, symbol, units, decimals, transfers: moves.length };
  }

  add(
    rule: PatternRuleId,
    /** What tells this finding from another of the same rule and wallets. */
    key: string,
    subjects: readonly Wallet[],
    moves: readonly Move[],
    span: readonly [from: number, to: number],
    statement: string,
    totals: PatternTotal[],
    metrics: PatternFinding["metrics"],
    gaps: readonly string[] = [],
    /** What it says of one of its wallets or transactions, by node, where that isn't the whole. */
    notes?: Record<string, string>,
  ) {
    const { version } = this.rules[rule];
    const cited = [...new Map(moves.map((move) => [move.transfer, move])).values()].sort(inOrder);
    const chain = first(cited).chain;
    // It is told apart by the wallets it began with: a filter's can be about hundreds.
    const who = subjects
      .slice(0, 2)
      .map(({ address }) => address)
      .join("+");
    this.made.push({
      id: `pattern:${rule}@${version}:${chain}:${who}:${key}:${iso(span[0])}:${first(cited).tx}`,
      rule,
      version,
      tier: "derived",
      statement,
      chain,
      subjects: subjects.map(({ id }) => id),
      edges: cited.map(({ edge }) => edge),
      txs: [...new Set(cited.map(({ tx }) => tx))],
      txNodes: [...new Set(cited.map((move) => nodeId.tx(move.chain, move.tx)))],
      start: iso(span[0]),
      end: iso(span[1]),
      totals,
      metrics,
      gaps: [...gaps, ...this.gapsOf(subjects, cited)],
      ...(notes && { notes }),
    });
  }

  private gapsOf(subjects: readonly Wallet[], cited: readonly Move[]): string[] {
    const gaps: string[] = [];
    const say = (n: number, one: string, many: string) => {
      if (n > 0) gaps.push(`${count(n)} ${n === 1 ? one : many}`);
    };
    const of = (why: keyof LeftOut) => subjects.reduce((n, { leftOut }) => n + leftOut[why], 0);
    const [has, have] = ["other transfer here has", "other transfers here have"];
    say(
      of("undated"),
      `${has} no exact time and is left out.`,
      `${have} no exact time and are left out.`,
    );
    say(
      of("unsigned"),
      `${has} no transaction and is left out.`,
      `${have} no transaction and are left out.`,
    );
    say(
      of("uncertain"),
      `${has} sources that disagree and is left out.`,
      `${have} sources that disagree and are left out.`,
    );
    say(
      cited.filter(({ displayed }) => displayed).length,
      "amount is a figure as its source shows it, not base units.",
      "amounts are figures as their source shows them, not base units.",
    );
    say(
      cited.filter(({ event }) => event === "aggregated_drain").length,
      "row adds several transfers up under one transaction.",
      "rows add several transfers up under one transaction each.",
    );
    return gaps;
  }
}
