import type { Chain } from "../schema/chain";

/**
 * What the pattern rules find (ADR-050). A finding says what a set of transfers looks like, in
 * numbers anyone can add up again from the transactions it cites. It never says who sent them, who
 * owns a wallet or that two wallets are one.
 */
export type PatternRuleId =
  | "fixed-size-transfers"
  | "descending-denominations"
  | "deposit-cadence"
  | "overlapping-deposits"
  | "inflow-forwarding"
  | "near-complete-outflow"
  | "lookalike-transfers"
  | "bridge-crossing"
  | "mixer-both-sides";

export interface PatternRule {
  id: PatternRuleId;
  /** Goes up when the rule would give another answer for the same transfers. */
  version: number;
  description: string;
}

/** An exact amount: whole units of one asset, and where its point goes. */
export interface PatternAmount {
  chain: Chain;
  asset: string;
  symbol: string;
  units: bigint;
  decimals: number;
}

export interface PatternTotal extends PatternAmount {
  of: "deposited" | "received" | "sent" | "set aside" | "withdrawn";
  /** The wallet that sent or received it. */
  wallet: string;
  transfers: number;
}

export interface PatternFinding {
  /** The same for the same transfers, however the case's files are ordered. */
  id: string;
  rule: PatternRuleId;
  version: number;
  tier: "derived";
  /** What the transfers show, as counted. */
  statement: string;
  /** Where it began. A crossing ends on another chain: `txNodes` says which each transaction is on. */
  chain: Chain;
  /** The wallets it is about, as node ids. Two are two wallets: they are never merged. */
  subjects: string[];
  /** Every transfer it rests on, in the order they happened. */
  edges: string[];
  /** Their transactions, each once, in the same order. */
  txs: string[];
  /** The same transactions as the graph's nodes, each on its own chain. */
  txNodes: string[];
  /** When what it describes began and ended, in UTC. */
  start: string;
  end: string;
  totals: PatternTotal[];
  metrics: Record<string, string | number | boolean | null>;
  /** What the case doesn't hold, or what was left out, that a reader needs to weigh it. */
  gaps: string[];
  /**
   * What it says of one of its wallets or transactions, by node, where that isn't the whole: which
   * address one lookalike copies, or which payout belongs to one deposit (ADR-051).
   */
  notes?: Record<string, string>;
}

export interface PatternConfig {
  /**
   * The chains the six rules on behaviour read. They count on what an EVM transfer is, so Solana
   * isn't one.
   */
  chains: readonly Chain[];
  /** The chains the lookalike filter, bridge records and the two sides of a mixer are read on. */
  linkChains: readonly Chain[];
  /** The most of each asset that is a speck and no payment, by its symbol. */
  dustAtMost: Readonly<Record<string, string>>;
  /** For any other asset, a speck is this many times smaller than the real transfer it follows. */
  dustBeside: number;
  /** How long after a real transfer a near-copy's speck is taken to be about it. */
  lookalikeWindowSeconds: number;
  /** How far one chain's clock may be behind another's before a payout came before its deposit. */
  chainClockSeconds: number;
  /** The share of what a wallet paid out, in percent, that the case has to show coming in. */
  accountedPercent: number;
  /** Transfers further apart than this are two bursts. */
  burstGapSeconds: number;
  /** How many transfers of one size make a repeat. */
  minRepeats: number;
  /** How many deposits a falling run of sizes needs. */
  minDescending: number;
  /** How many deposits a burst needs before the time between them says anything. */
  minCadenceDeposits: number;
  /** How far from the middle gap a gap may be: one Ethereum slot. */
  cadenceToleranceSeconds: number;
  /** The share of gaps, in percent, that has to be that close. */
  cadencePercent: number;
  /**
   * How many deposits a run needs to count as a cycle, how many cycles make a repeat, and how soon
   * after new money a run has to start.
   */
  minCycleDeposits: number;
  minCycles: number;
  cycleWithinSeconds: number;
  /** How many deposits each wallet's burst needs before two can overlap, and how far apart they start. */
  minOverlapDeposits: number;
  overlapStartSeconds: number;
  /**
   * How many weak signals connect two wallets when no transfer does. A shared block and a shared
   * rhythm are each common between strangers who use one mixer at the same time.
   */
  minWeakSignals: number;
  /** A wallet that paid, or was paid by, more wallets than this may be a service: it links nobody. */
  maxSharedCounterparties: number;
  /** How many wallets have to pay in for a fan-in, and the time they have to do it in. */
  minFanInSenders: number;
  fanInWindowSeconds: number;
  /**
   * The share of what came in, in percent, that has to go out, and how soon after the last of it.
   * Much more going out than came in is older money, so there is a most as well.
   */
  forwardPercent: number;
  forwardAtMostPercent: number;
  forwardWindowSeconds: number;
  /** The share of what it held, in percent, that one burst has to send, and what may be left. */
  emptiedPercent: number;
  leftBelow: string;
  /** Parts a case gives a wallet that mean many people use it, and that it only sends bait. */
  serviceParts: readonly string[];
  lookalikeParts: readonly string[];
}
