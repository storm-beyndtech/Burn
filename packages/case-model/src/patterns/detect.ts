import type { CaseIndex } from "../graph/index";
import {
  type FailedTransfer,
  type GraphEdgeOf,
  nodeId,
  type StatedBalance,
  type TransferEvent,
} from "../graph/types";
import { CHAIN_NAME, type Chain, decimalToUnits } from "../schema/chain";
import { denominationsOf, isWrappedCoin, MIXER_ADDRESSES, mixerAt } from "./registry";
import type {
  PatternConfig,
  PatternFinding,
  PatternRule,
  PatternRuleId,
  PatternTotal,
} from "./types";

/**
 * Six rules that read patterns off a case's transfers (ADR-050). They are pure and deterministic:
 * the same transfers give the same findings, whatever order the files hold them in. Everything is
 * counted in whole units. A rule reads one wallet's own transfers on one chain, and never walks
 * through a mixer, a wrapped-coin contract or any other shared service to reach another wallet.
 *
 * Left out of every rule, and counted in a finding's gaps where that matters: a transfer with no
 * exact time, one that names no transaction, and one the index can't tell apart from another
 * (ADR-032). Dust, transfers to or from a lookalike and transfers of nothing are left out too.
 */
export const PATTERN_RULES: Readonly<Record<PatternRuleId, PatternRule>> = {
  "fixed-size-transfers": {
    id: "fixed-size-transfers",
    version: 1,
    description: "One wallet sent one round amount to one place several times in one burst.",
  },
  "descending-denominations": {
    id: "descending-denominations",
    version: 1,
    description: "A burst of mixer deposits went from larger sizes to smaller ones.",
  },
  "deposit-cadence": {
    id: "deposit-cadence",
    version: 1,
    description:
      "Mixer deposits came at a regular interval, or in runs that each followed new money.",
  },
  "overlapping-deposits": {
    id: "overlapping-deposits",
    version: 1,
    description:
      "Two wallets deposited to one mixer at the same time, and something else connects them.",
  },
  "inflow-forwarding": {
    id: "inflow-forwarding",
    version: 1,
    description: "A wallet sent on nearly all of what had just come in.",
  },
  "near-complete-outflow": {
    id: "near-complete-outflow",
    version: 1,
    description: "A wallet's transfers out left next to nothing, by a known balance.",
  },
};

export const DEFAULT_PATTERN_CONFIG: PatternConfig = {
  chains: ["ethereum", "base", "optimism"],
  burstGapSeconds: 120,
  minRepeats: 3,
  minDescending: 3,
  minCadenceDeposits: 4,
  cadenceToleranceSeconds: 12,
  cadencePercent: 75,
  minCycleDeposits: 2,
  minCycles: 2,
  cycleWithinSeconds: 24 * 60 * 60,
  minOverlapDeposits: 2,
  overlapStartSeconds: 30 * 60,
  minWeakSignals: 2,
  maxSharedCounterparties: 10,
  minFanInSenders: 2,
  fanInWindowSeconds: 24 * 60 * 60,
  forwardPercent: 90,
  forwardAtMostPercent: 110,
  forwardWindowSeconds: 24 * 60 * 60,
  emptiedPercent: 95,
  leftBelow: "0.1",
  serviceParts: ["Labelled Coinbase", "CoW Protocol"],
  lookalikeParts: ["Lookalike"],
};

const COIN = "ETH";
/** Amounts compare at the most places an amount can have, so 1.0 at 1 place is 1 at 18. */
const PLACES = 30;
const RULE_ORDER = Object.keys(PATTERN_RULES);

type Funds = GraphEdgeOf<"funds">;

/** One transfer as the rules read it. */
interface Move {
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
}

/** Why a wallet's transfers were left out of the rules. */
interface LeftOut {
  undated: number;
  unsigned: number;
  uncertain: number;
}

interface Wallet {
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
  /** Everything that changed what it held, dust and transfers with a lookalike included. */
  all: Move[];
  leftOut: LeftOut;
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const sum = (moves: readonly Move[]) => moves.reduce((total, { value }) => total + value, 0n);
const seconds = (from: Move, to: Move) => (to.ms - from.ms) / 1000;
const first = (moves: readonly Move[]) => moves[0] as Move;
const last = (moves: readonly Move[]) => moves[moves.length - 1] as Move;

/** In the order they happened. Where the case can't say, by transaction, so it is always the same. */
const inOrder = (a: Move, b: Move) =>
  a.ms - b.ms ||
  (a.block ?? -1) - (b.block ?? -1) ||
  (a.txIndex ?? -1) - (b.txIndex ?? -1) ||
  (a.nonce ?? -1) - (b.nonce ?? -1) ||
  byText(a.tx, b.tx) ||
  byText(a.transfer, b.transfer);

/** Whether the case says which of one wallet's two transfers came first. */
const ordered = (a: Move, b: Move) => {
  if (a.ms !== b.ms) return true;
  const says = (x: number | undefined, y: number | undefined) =>
    x !== undefined && y !== undefined && x !== y;
  return says(a.block, b.block) || says(a.txIndex, b.txIndex) || says(a.nonce, b.nonce);
};

const coin = (written: string) => decimalToUnits(written, PLACES) ?? 0n;
const WHOLE = 10n ** BigInt(PLACES);
/** Whether some mixer the rules know takes this amount of the coin. */
const isMixerSize = (value: bigint) =>
  MIXER_ADDRESSES.some(
    ({ denomination }) => denomination !== undefined && coin(denomination) === value,
  );

/** An amount in full, with its thousands marked and no zeros after its last digit. */
function figure(value: bigint): string {
  const digits = value.toString().padStart(PLACES + 1, "0");
  const whole = digits.slice(0, -PLACES).replace(/\B(?=(\d{3})+$)/g, ",");
  const fraction = digits.slice(-PLACES).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

const iso = (ms: number) => new Date(ms).toISOString().replace(".000Z", "Z");
const clock = (ms: number) => iso(ms).replace("T", " ").replace("Z", "");
/** `between 2026-11-02 12:00:00 and 12:05:00 UTC`: the day once when it is the same day. */
function between(from: number, to: number): string {
  if (from === to) return `at ${clock(from)} UTC`;
  const [start, end] = [clock(from), clock(to)];
  return `between ${start} and ${end.slice(0, 10) === start.slice(0, 10) ? end.slice(11) : end} UTC`;
}
const count = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, word: string) => `${count(n)} ${word}${n === 1 ? "" : "s"}`;
const listed = (parts: readonly string[]) =>
  parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;

/** The case's transfers on the chains the rules read, by wallet. */
function readWallets(index: CaseIndex, config: PatternConfig): Map<string, Wallet> {
  const { graph } = index;
  const chains = new Set<Chain>(config.chains);
  const wallets = new Map<string, Wallet>();
  // A Solana desk has a hundred thousand transfers and none to read: its wallets' ids say so.
  const starts = config.chains.map((chain) => nodeId.wallet(chain, ""));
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
    const parts = node.part?.split(", ") ?? [];
    const made: Wallet = {
      id,
      chain: node.chain,
      address: node.address,
      service:
        mixerAt(node.chain, node.address) !== undefined ||
        isWrappedCoin(node.chain, node.address) ||
        parts.some((part) => config.serviceParts.includes(part)),
      lookalike: parts.some((part) => config.lookalikeParts.includes(part)),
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

  const moves: { move: Move; from: Wallet; to: Wallet; bait: boolean }[] = [];
  const seen = new Set<string>();
  for (const id of index.edgesByKind.get("funds") ?? []) {
    const funds = graph.getEdgeAttributes(id) as Funds;
    const { amount } = funds;
    if (!chains.has(amount.chain)) continue;
    const from = walletOf(graph.source(id));
    const to = walletOf(graph.target(id));
    if (!from || !to || amount.units === 0n) continue;
    // A day is not a time: only a transfer seen at one moment has a place in an order.
    const dated = funds.firstSeen !== null && funds.firstSeen === funds.lastSeen;
    const why: keyof LeftOut | null =
      funds.tx === null
        ? "unsigned"
        : funds.identity === "uncertain" || funds.identity === "conflict"
          ? "uncertain"
          : dated
            ? null
            : "undated";
    if (why !== null || funds.tx === null || funds.firstSeen === null) {
      if (why === null) continue;
      from.leftOut[why] += 1;
      if (to !== from) to.leftOut[why] += 1;
      continue;
    }
    const transfer = funds.transfer ?? id;
    if (seen.has(transfer)) continue;
    seen.add(transfer);
    moves.push({
      from,
      to,
      bait: funds.dust === true || from.lookalike || to.lookalike,
      move: {
        edge: id,
        transfer,
        from: from.id,
        to: to.id,
        chain: amount.chain,
        asset: amount.asset,
        symbol: ("symbol" in amount && amount.symbol) || amount.asset,
        value: amount.units * 10n ** BigInt(PLACES - amount.decimals),
        decimals: amount.decimals,
        displayed: "displayed" in amount && amount.displayed === true,
        tx: funds.tx,
        ms: Date.parse(funds.firstSeen),
        block: funds.block,
        txIndex: funds.txIndex,
        nonce: funds.nonce,
        event: funds.event,
      },
    });
  }
  moves.sort((a, b) => inOrder(a.move, b.move));
  for (const { move, from, to, bait } of moves) {
    // What a wallet sends itself changes nothing it holds.
    if (from === to) continue;
    from.all.push(move);
    to.all.push(move);
    if (bait) continue;
    from.out.push(move);
    to.in.push(move);
  }
  return wallets;
}

/** Splits transfers, in order, where the next is more than `gap` seconds after the one before. */
function burstsOf(moves: readonly Move[], gap: number): Move[][] {
  const bursts: Move[][] = [];
  for (const move of moves) {
    const open = bursts.at(-1);
    if (open && seconds(last(open), move) <= gap) open.push(move);
    else bursts.push([move]);
  }
  return bursts;
}

const groupBy = (moves: readonly Move[], keyOf: (move: Move) => string) => {
  const groups = new Map<string, Move[]>();
  for (const move of moves) {
    const key = keyOf(move);
    const group = groups.get(key);
    if (group) group.push(move);
    else groups.set(key, [move]);
  }
  return groups;
};

/** How many there are of each size, the largest first. */
function sizesOf(moves: readonly Move[]): [value: bigint, times: number][] {
  const sizes = new Map<bigint, number>();
  for (const { value } of moves) sizes.set(value, (sizes.get(value) ?? 0) + 1);
  return [...sizes].sort(([a], [b]) => (a > b ? -1 : a < b ? 1 : 0));
}
const sizeWords = (sizes: readonly [bigint, number][], symbol: string) =>
  listed(sizes.map(([value, times]) => `${count(times)} of ${figure(value)} ${symbol}`));

class Detector {
  private readonly wallets: Map<string, Wallet>;
  private readonly config: PatternConfig;
  private readonly findings: PatternFinding[] = [];

  constructor(index: CaseIndex, config: PatternConfig) {
    this.config = config;
    this.wallets = readWallets(index, config);
  }

  run(): PatternFinding[] {
    const bursts: Burst[] = [];
    for (const wallet of this.wallets.values()) {
      // A mixer's and a wrapped coin's own transfers are everyone's who uses it.
      if (this.isContract(wallet)) continue;
      this.fixedSizes(wallet);
      for (const [mixer, deposits] of this.depositsOf(wallet)) {
        const split = burstsOf(deposits, this.config.burstGapSeconds);
        for (const moves of split) {
          this.cadence(wallet, mixer, moves);
          bursts.push({ wallet, mixer, moves });
        }
        for (const { moves, failed } of this.withRetries(wallet, mixer, split))
          this.descending(wallet, mixer, moves, failed);
        this.cycles(wallet, mixer, deposits);
      }
      if (wallet.service || wallet.lookalike) continue;
      this.forwarding(wallet);
      this.emptied(wallet);
    }
    this.overlaps(bursts);
    return this.findings.sort(
      (a, b) =>
        Date.parse(a.start) - Date.parse(b.start) ||
        RULE_ORDER.indexOf(a.rule) - RULE_ORDER.indexOf(b.rule) ||
        byText(a.id, b.id),
    );
  }

  private isContract = ({ chain, address }: Wallet) =>
    mixerAt(chain, address) !== undefined || isWrappedCoin(chain, address);

  private name(id: string): string {
    const { address } = this.wallets.get(id) as Wallet;
    return `${address.slice(0, 6)}…${address.slice(-4)}`;
  }

  private mixerTo(move: Move) {
    const { chain, address } = this.wallets.get(move.to) as Wallet;
    return mixerAt(chain, address);
  }

  /**
   * A wallet's deposits by mixer: the chain's coin, sent to one of its addresses, in a size that
   * address takes. A row that adds several transfers up is not a deposit.
   */
  private depositsOf(wallet: Wallet): Map<string, Move[]> {
    const deposits = new Map<string, Move[]>();
    for (const move of wallet.out) {
      const at = this.mixerTo(move);
      if (!at || move.asset !== COIN || move.event === "aggregated_drain") continue;
      const sizes = at.denomination ? [at.denomination] : denominationsOf(at.chain, at.mixer);
      if (!sizes.some((size) => coin(size) === move.value)) continue;
      const known = deposits.get(at.mixer);
      if (known) known.push(move);
      else deposits.set(at.mixer, [move]);
    }
    return deposits;
  }

  private total(of: PatternTotal["of"], wallet: string, moves: readonly Move[]): PatternTotal {
    const { chain, asset, symbol } = first(moves);
    const decimals = Math.max(...moves.map((move) => move.decimals));
    const units = sum(moves) / 10n ** BigInt(PLACES - decimals);
    return { of, wallet, chain, asset, symbol, units, decimals, transfers: moves.length };
  }

  private add(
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
  ) {
    const { version } = PATTERN_RULES[rule];
    const cited = [...new Map(moves.map((move) => [move.transfer, move])).values()].sort(inOrder);
    const chain = first(cited).chain;
    const who = subjects.map(({ address }) => address).join("+");
    this.findings.push({
      id: `pattern:${rule}@${version}:${chain}:${who}:${key}:${iso(span[0])}:${first(cited).tx}`,
      rule,
      version,
      tier: "derived",
      statement,
      chain,
      subjects: subjects.map(({ id }) => id),
      edges: cited.map(({ edge }) => edge),
      txs: [...new Set(cited.map(({ tx }) => tx))],
      start: iso(span[0]),
      end: iso(span[1]),
      totals,
      metrics,
      gaps: [...gaps, ...this.gapsOf(subjects, cited)],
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

  // -------------------------------------------------------------------------------------------
  // What a wallet held.

  /**
   * What a wallet held of an asset, by the ledger the case says is complete. Undefined when the
   * case doesn't say so, when a transfer of it was left out, or when the ledger ever goes below
   * nothing, which a complete one can't.
   */
  private byLedger(wallet: Wallet, asset: string, until: (move: Move) => boolean) {
    const { undated, unsigned, uncertain } = wallet.leftOut;
    if (!wallet.ledgers.includes(asset) || undated + unsigned + uncertain > 0) return undefined;
    let held = 0n;
    let answer: bigint | undefined;
    for (const move of wallet.all) {
      if (move.asset !== asset) continue;
      if (answer === undefined && !until(move)) answer = held;
      held += move.to === wallet.id ? move.value : -move.value;
      if (held < 0n) return undefined;
    }
    return answer ?? held;
  }

  /** The balance the case states nearest a moment, with no transfer it knows of in between. */
  private byBalance(wallet: Wallet, asset: string, at: number, side: "before" | "after") {
    const stated = wallet.balances
      .filter((balance) => balance.asset === asset)
      .map(({ amount, time }) => ({ value: coin(amount), ms: Date.parse(time) }))
      // In the same second nobody can say which came first.
      .filter(({ ms }) => (side === "before" ? ms < at : ms > at))
      .sort((a, b) => (side === "before" ? b.ms - a.ms : a.ms - b.ms))[0];
    if (!stated) return undefined;
    const [from, to] = side === "before" ? [stated.ms, at] : [at, stated.ms];
    const moved = wallet.all.some(
      (move) =>
        move.asset === asset &&
        (side === "before" ? move.ms >= from && move.ms < to : move.ms > from && move.ms <= to),
    );
    return moved ? undefined : stated;
  }

  // -------------------------------------------------------------------------------------------
  // The rules.

  /**
   * 1. The same amount, several times in one burst, to one place. A whole number, or a size a mixer
   * takes: an odd amount that repeats is more often a price or a pay-out.
   */
  private fixedSizes(wallet: Wallet) {
    const { burstGapSeconds, minRepeats } = this.config;
    const single = wallet.out.filter(({ event }) => event !== "aggregated_drain");
    // A mixer's pools and its router are one place to send to.
    const places = groupBy(
      single,
      (move) => `${this.mixerTo(move)?.mixer ?? move.to}|${move.asset}`,
    );
    for (const [place, moves] of places)
      for (const burst of burstsOf(moves, burstGapSeconds)) {
        const { chain, symbol, to, asset } = first(burst);
        const repeated = sizesOf(burst).filter(
          ([value, times]) =>
            times >= minRepeats && (value % WHOLE === 0n || (asset === COIN && isMixerSize(value))),
        );
        if (repeated.length === 0) continue;
        const sizes = new Set(repeated.map(([value]) => value));
        const cited = burst.filter(({ value }) => sizes.has(value));
        const mixer = this.mixerTo(first(cited))?.mixer ?? null;
        const [from, until] = [first(cited).ms, last(cited).ms];
        const [only] = repeated as [[bigint, number]];
        const what =
          repeated.length === 1
            ? `${count(cited.length)} ${mixer ? "deposits" : "transfers"} of ${figure(only[0])} ${symbol}`
            : `${count(cited.length)} ${mixer ? "deposits" : "transfers"} in repeated sizes (${sizeWords(repeated, symbol)})`;
        this.add(
          "fixed-size-transfers",
          place,
          [wallet],
          cited,
          [from, until],
          `${this.name(wallet.id)} ${mixer ? "made" : "sent"} ${what} to ${mixer ?? this.name(to)} on ${CHAIN_NAME[chain]} ${between(from, until)}, ${figure(sum(cited))} ${symbol} in total.`,
          [this.total(mixer ? "deposited" : "sent", wallet.id, cited)],
          {
            recipient: mixer ? null : to,
            mixer,
            sizes: repeated.length,
            largestSize: figure(repeated[0]?.[0] ?? 0n),
            seconds: (until - from) / 1000,
          },
        );
      }
  }

  /** 2. Deposits from the larger sizes to the smaller, and whether that is how a balance divides. */
  private descending(wallet: Wallet, mixer: string, burst: readonly Move[], failed: number) {
    // Money that comes in partway starts the sizes again, so a burst that isn't one falling run is
    // read as the parts between what came in.
    const parts = this.falls(burst) ? [burst] : this.partsBetweenInflows(wallet, burst);
    for (const part of parts) {
      const sizes = sizesOf(part);
      if (part.length < this.config.minDescending || sizes.length < 2 || !this.falls(part))
        continue;
      const { chain, symbol } = first(part);
      const [from, until] = [first(part).ms, last(part).ms];
      const stated = this.byBalance(wallet, COIN, from, "before");
      const opening = first(part);
      const held =
        stated?.value ?? this.byLedger(wallet, COIN, (move) => inOrder(move, opening) < 0);
      const greedy = held === undefined ? undefined : this.greedy(chain, mixer, held);
      const matches =
        greedy === undefined
          ? null
          : greedy.length === sizes.length &&
            greedy.every(([value, times], at) => {
              const [size, seen] = sizes[at] as [bigint, number];
              return size === value && seen === times;
            });
      const tied = part.filter((move, at) => at > 0 && !ordered(part[at - 1] as Move, move)).length;
      const split =
        held === undefined
          ? ""
          : ` It held ${figure(held)} ${symbol} before the first by ${stated ? "a balance the case states" : "the case's ledger"}, and these ${matches ? "are" : "are not"} the counts a largest-first split of that gives.`;
      this.add(
        "descending-denominations",
        mixer,
        [wallet],
        part,
        [from, until],
        `${this.name(wallet.id)} made ${plural(part.length, "deposit")} to ${mixer} on ${CHAIN_NAME[chain]} ${between(from, until)}, none larger than the one before: ${sizeWords(sizes, symbol)}.${split}`,
        [this.total("deposited", wallet.id, part)],
        {
          mixer,
          sizes: sizes.length,
          greedySplit: matches === null ? "not checked" : matches ? "matches" : "differs",
          heldBefore: held === undefined ? null : figure(held),
          failedBetween: failed,
        },
        [
          ...(failed > 0
            ? [
                `${plural(failed, "failed deposit")} came in between, each before one of the same size that went through.`,
              ]
            : []),
          ...(held === undefined
            ? ["What it held before the first deposit isn't known, so the split wasn't checked."]
            : []),
          ...(tied > 0
            ? [
                `${plural(tied, "deposit")} came in the same second as the one before, and the case doesn't give their order.`,
              ]
            : []),
        ],
      );
    }
  }

  /**
   * Bursts joined where all that parts them is a deposit that failed and was tried again: nothing
   * else moved in or out in between, and the next deposit is of a size that failed.
   */
  private withRetries(wallet: Wallet, mixer: string, bursts: readonly Move[][]) {
    const money = [...wallet.in, ...wallet.out];
    const joined: { moves: Move[]; failed: number }[] = [];
    for (const moves of bursts) {
      const open = joined.at(-1);
      const [from, until] = [open?.moves.at(-1), first(moves)];
      const failed = from
        ? wallet.failed.filter(({ to, asset, time }) => {
            const ms = Date.parse(time);
            return (
              mixerAt(wallet.chain, to)?.mixer === mixer &&
              asset === COIN &&
              ms >= from.ms &&
              ms <= until.ms
            );
          })
        : [];
      const retried =
        failed.length > 0 && failed.every(({ amount }) => coin(amount) === until.value);
      const quiet =
        from && !money.some((move) => inOrder(from, move) < 0 && inOrder(move, until) < 0);
      if (open && retried && quiet) {
        open.moves.push(...moves);
        open.failed += failed.length;
      } else joined.push({ moves: [...moves], failed: 0 });
    }
    return joined;
  }

  /** Whether each is no larger than the one before. Ones with no order between them are no order. */
  private falls(moves: readonly Move[]): boolean {
    let floor: bigint | undefined;
    let tied: Move[] = [];
    const settle = () => {
      const sizes = sizesOf(tied).map(([value]) => value);
      const [largest, smallest] = [sizes[0] as bigint, sizes.at(-1) as bigint];
      if (floor !== undefined && largest > floor) return false;
      floor = smallest;
      return true;
    };
    for (const move of moves) {
      const before = tied.at(-1);
      if (before && ordered(before, move)) {
        if (!settle()) return false;
        tied = [];
      }
      tied.push(move);
    }
    return tied.length === 0 || settle();
  }

  /** What else came into a wallet in the mixer's asset, other than from a mixer. */
  private fundingOf(wallet: Wallet): Move[] {
    return wallet.in.filter((move) => {
      const { chain, address } = this.wallets.get(move.from) as Wallet;
      return move.asset === COIN && !mixerAt(chain, address);
    });
  }

  private partsBetweenInflows(wallet: Wallet, burst: readonly Move[]): Move[][] {
    const funding = this.fundingOf(wallet);
    const parts: Move[][] = [];
    for (const move of burst) {
      const open = parts.at(-1);
      const before = open?.at(-1);
      const funded =
        before && funding.some((each) => inOrder(before, each) < 0 && inOrder(each, move) < 0);
      if (open && !funded) open.push(move);
      else parts.push([move]);
    }
    return parts;
  }

  /** As many of the largest size as fit, then of the next. */
  private greedy(chain: Chain, mixer: string, held: bigint): [bigint, number][] {
    let left = held;
    return denominationsOf(chain, mixer).flatMap((written): [bigint, number][] => {
      const size = coin(written);
      const times = left / size;
      left -= times * size;
      return times > 0n ? [[size, Number(times)]] : [];
    });
  }

  /**
   * The gap a burst keeps to, when it keeps to one: the middle of its gaps by length, and the
   * shorter of the two in the middle when there is an even number, so it is always a gap that was.
   */
  private rhythmOf(burst: readonly Move[]) {
    const { minCadenceDeposits, cadenceToleranceSeconds, cadencePercent } = this.config;
    if (burst.length < minCadenceDeposits) return undefined;
    const gaps = burst.slice(1).map((move, at) => seconds(burst[at] as Move, move));
    const middle = [...gaps].sort((a, b) => a - b)[(gaps.length - 1) >> 1] as number;
    // Several in one block is no interval.
    if (middle < 1) return undefined;
    const near = gaps.filter((gap) => Math.abs(gap - middle) <= cadenceToleranceSeconds).length;
    return near * 100 < gaps.length * cadencePercent
      ? undefined
      : { middle, near, gaps: gaps.length };
  }

  /** 3a. Deposits at a regular interval. */
  private cadence(wallet: Wallet, mixer: string, burst: readonly Move[]) {
    const rhythm = this.rhythmOf(burst);
    if (!rhythm) return;
    const { middle, near, gaps } = rhythm;
    // Supporting detail where the case has it. A failed transaction uses a number up too.
    const nonces = burst.flatMap(({ nonce }) => nonce ?? []);
    const used = new Set([...nonces, ...wallet.failed.flatMap(({ nonce }) => nonce ?? [])]);
    const consecutive =
      nonces.length < burst.length
        ? null
        : nonces.every((nonce, at) => {
            for (let next = (nonces[at - 1] ?? nonce) + 1; next < nonce; next++)
              if (!used.has(next)) return false;
            return at === 0 || nonce > (nonces[at - 1] as number);
          });
    const [from, until] = [first(burst).ms, last(burst).ms];
    this.add(
      "deposit-cadence",
      `interval:${mixer}`,
      [wallet],
      burst,
      [from, until],
      `${this.name(wallet.id)} made ${plural(burst.length, "deposit")} to ${mixer} on ${CHAIN_NAME[first(burst).chain]} ${between(from, until)}. The middle gap between them was ${plural(middle, "second")}, and ${count(near)} of the ${count(gaps)} gaps were within ${plural(this.config.cadenceToleranceSeconds, "second")} of it.${consecutive ? " Their nonces are consecutive." : ""}`,
      [this.total("deposited", wallet.id, burst)],
      {
        variant: "interval",
        mixer,
        medianSeconds: middle,
        gapsNear: near,
        gaps,
        consecutiveNonces: consecutive,
      },
    );
  }

  /** 3b. Runs of deposits that stop, and start again only after new money came in. */
  private cycles(wallet: Wallet, mixer: string, deposits: readonly Move[]) {
    const { burstGapSeconds, minCycleDeposits, minCycles, cycleWithinSeconds } = this.config;
    const funding = this.fundingOf(wallet);
    const runs: Run[] = [];
    for (const move of deposits) {
      const open = runs.at(-1);
      const before = open?.deposits.at(-1);
      const came =
        before && seconds(before, move) > burstGapSeconds
          ? funding.filter((each) => inOrder(before, each) < 0 && inOrder(each, move) < 0)
          : [];
      // New money that lay longer than a day isn't what set the next run off.
      if (came.length > 0 && seconds(last(came), move) > cycleWithinSeconds) came.length = 0;
      if (open && came.length === 0) open.deposits.push(move);
      else runs.push({ deposits: [move], after: came });
    }
    const cycles = runs.filter((run) => run.deposits.length >= minCycleDeposits);
    if (cycles.length < minCycles) return;
    const made = cycles.flatMap((cycle) => cycle.deposits);
    const refills = cycles.slice(1).flatMap((cycle) => cycle.after);
    const { chain, symbol } = first(made);
    const [from, until] = [first(made).ms, last(made).ms];
    const larger = cycles
      .slice(1)
      .every((cycle, at) => first(cycle.deposits).value > last((cycles[at] as Run).deposits).value);
    this.add(
      "deposit-cadence",
      `cycles:${mixer}`,
      [wallet],
      [...made, ...refills],
      [from, until],
      `${this.name(wallet.id)} deposited to ${mixer} on ${CHAIN_NAME[chain]} in ${count(cycles.length)} separate runs ${between(from, until)}: ${listed(cycles.map((cycle) => `${figure(sum(cycle.deposits))} ${symbol} in ${plural(cycle.deposits.length, "deposit")} from ${clock(first(cycle.deposits).ms)}`))}. More ${symbol} came in before each run after the first.${larger ? " Each of those began with a larger size than the run before it ended with." : ""}`,
      [
        this.total("deposited", wallet.id, made),
        ...(refills.length > 0 ? [this.total("received", wallet.id, refills)] : []),
      ],
      {
        variant: "cycles",
        mixer,
        cycles: cycles.length,
        deposits: made.length,
        restartsLarger: larger,
      },
    );
  }

  /**
   * 4. Two wallets in one mixer at the same time. Alone that is a coincidence anyone could be part
   * of, so it is a finding only when something else connects the two. Each pair stands on its own:
   * two pairs that share a wallet say nothing about the other two.
   */
  private overlaps(bursts: readonly Burst[]) {
    const { minOverlapDeposits, overlapStartSeconds } = this.config;
    const groups = new Map<string, Burst[]>();
    for (const burst of bursts) {
      if (burst.moves.length < minOverlapDeposits) continue;
      const key = `${burst.wallet.chain}|${burst.mixer}`;
      groups.set(key, [...(groups.get(key) ?? []), burst]);
    }
    for (const group of groups.values()) {
      group.sort(
        (a, b) => inOrder(first(a.moves), first(b.moves)) || byText(a.wallet.id, b.wallet.id),
      );
      for (const [at, one] of group.entries())
        for (const other of group.slice(at + 1)) {
          if (first(other.moves).ms > last(one.moves).ms) break;
          if (seconds(first(one.moves), first(other.moves)) > overlapStartSeconds) break;
          if (other.wallet !== one.wallet) this.overlap(one, other);
        }
    }
  }

  private overlap(one: Burst, other: Burst) {
    const pair = [one, other].sort((a, b) => byText(a.wallet.id, b.wallet.id)) as [Burst, Burst];
    const signals = this.signalsBetween(...pair);
    const weak = signals.every((signal) => signal.weak);
    if (weak && signals.length < this.config.minWeakSignals) return;
    const { mixer } = one;
    const from = Math.max(first(one.moves).ms, first(other.moves).ms);
    const until = Math.min(last(one.moves).ms, last(other.moves).ms);
    const { chain, symbol } = first(one.moves);
    const each = ({ wallet, moves }: Burst) =>
      `${this.name(wallet.id)} made ${plural(moves.length, "deposit")} (${figure(sum(moves))} ${symbol})`;
    this.add(
      "overlapping-deposits",
      mixer,
      pair.map(({ wallet }) => wallet),
      [...pair.flatMap(({ moves }) => moves), ...signals.flatMap(({ moves }) => moves)],
      [from, until],
      `${each(pair[0])} and ${each(pair[1])} to ${mixer} on ${CHAIN_NAME[chain]} in bursts that overlap ${between(from, until)}. ${signals.map(({ words }) => words).join(" ")}`,
      pair.map(({ wallet, moves }) => this.total("deposited", wallet.id, moves)),
      {
        mixer,
        overlapSeconds: (until - from) / 1000,
        signals: signals.map(({ kind }) => kind).join(", "),
      },
      weak
        ? ["Unrelated wallets that use a mixer at the same time can share these by chance."]
        : [],
    );
  }

  /** What connects two bursts' wallets. Nothing that passes through a service counts. */
  private signalsBetween(a: Burst, b: Burst): Signal[] {
    const [one, other] = [a.wallet, b.wallet];
    const signals: Signal[] = [];
    for (const [sender, receiver] of [
      [one, other],
      [other, one],
    ] as const) {
      const moves = sender.out.filter((move) => move.to === receiver.id);
      if (moves.length > 0)
        signals.push({
          kind: "direct transfer",
          words: `${this.name(sender.id)} sent ${plural(moves.length, "transfer")} to ${this.name(receiver.id)}.`,
          weak: false,
          moves,
        });
    }
    const shared = (
      mine: readonly Move[],
      theirs: readonly Move[],
      end: "from" | "to",
    ): [party: string, moves: [Move, Move]][] => {
      const firstOf = (moves: readonly Move[]) => {
        const found = new Map<string, Move>();
        for (const move of moves) if (!found.has(move[end])) found.set(move[end], move);
        return found;
      };
      const known = firstOf(theirs);
      return [...firstOf(mine)]
        .flatMap(([party, move]): [string, [Move, Move]][] => {
          const match = known.get(party);
          const wallet = this.wallets.get(party) as Wallet;
          if (!match || wallet === one || wallet === other || wallet.service) return [];
          const sides = new Set(
            (end === "from" ? wallet.out : wallet.in).map((each) =>
              end === "from" ? each.to : each.from,
            ),
          );
          return sides.size > this.config.maxSharedCounterparties ? [] : [[party, [move, match]]];
        })
        .sort(([x], [y]) => byText(x, y));
    };
    // A bridge pays out to everyone who uses it, so an arrival from one connects nobody. Nor does
    // a drained contract: whoever finds the hole is paid by it.
    const paid = ({ wallet, moves }: Burst) =>
      wallet.in.filter(
        (move) =>
          move.event !== "bridge_arrival" &&
          move.event !== "unwrap" &&
          move.event !== "aggregated_drain" &&
          inOrder(move, first(moves)) < 0,
      );
    const funders = shared(paid(a), paid(b), "from");
    if (funders.length > 0)
      signals.push({
        kind: "shared funder",
        words: `${listed(funders.map(([party]) => this.name(party)))} sent to both before they began.`,
        weak: false,
        moves: funders.flatMap(([, moves]) => moves),
      });
    const recipients = shared(one.out, other.out, "to");
    if (recipients.length > 0)
      signals.push({
        kind: "shared recipient",
        words: `Both also sent to ${listed(recipients.map(([party]) => this.name(party)))}.`,
        weak: false,
        moves: recipients.flatMap(([, moves]) => moves),
      });
    // By block where the case gives both, else by the second: a block has one time.
    const numbered = [...a.moves, ...b.moves].every(({ block }) => block !== undefined);
    const placeOf = (move: Move) => (numbered ? move.block : move.ms);
    const places = new Set(a.moves.map(placeOf));
    const together = [
      ...new Map(
        b.moves.filter((move) => places.has(placeOf(move))).map((move) => [placeOf(move), move]),
      ).values(),
    ];
    if (together.length > 0) {
      const what = numbered ? "block" : "second";
      signals.push({
        kind: `same ${what}`,
        words: `Both deposited in the same ${what} ${together.length === 1 ? "once, at" : `${count(together.length)} times, first at`} ${clock(first(together).ms)} UTC.`,
        weak: true,
        moves: [],
      });
    }
    const [mine, theirs] = [this.rhythmOf(a.moves), this.rhythmOf(b.moves)];
    if (mine && theirs && mine.middle === theirs.middle)
      signals.push({
        kind: "same rhythm",
        words: `The middle gap between deposits was ${plural(mine.middle, "second")} in both bursts.`,
        weak: true,
        moves: [],
      });
    return signals;
  }

  /** 5. What came in went on: from several transfers, a bridge or an unwrap, or from one transfer. */
  private forwarding(wallet: Wallet) {
    const { forwardPercent, forwardAtMostPercent, forwardWindowSeconds, fanInWindowSeconds } =
      this.config;
    // Wrapping a coin leaves it with the wallet: it isn't sent on.
    const kept = wallet.all.filter((move) => {
      const { chain, address } = this.wallets.get(move.to) as Wallet;
      return !isWrappedCoin(chain, address);
    });
    const money = new Set([...wallet.in, ...wallet.out]);
    for (const [, moves] of groupBy(kept, ({ asset }) => asset)) {
      let came: Move[] = [];
      let went: Move[] = [];
      const reached = () =>
        came.length > 0 && sum(went) * 100n >= sum(came) * BigInt(forwardPercent);
      const close = () => {
        if (reached()) this.forwarded(wallet, came, went);
        came = [];
        went = [];
      };
      for (const move of moves) {
        if (!money.has(move)) continue;
        const late = came.length > 0 && seconds(last(came), move) > forwardWindowSeconds;
        if (move.to === wallet.id) {
          const long = came.length > 0 && seconds(first(came), move) > fanInWindowSeconds;
          if (reached() || (went.length > 0 && (late || long))) close();
          // What came in more than a day before this isn't part of the same arrival.
          while (came.length > 0 && seconds(first(came), move) > fanInWindowSeconds) came.shift();
          came.push(move);
        } else {
          const older = (sum(went) + move.value) * 100n > sum(came) * BigInt(forwardAtMostPercent);
          if (late || older) close();
          if (came.length > 0) went.push(move);
        }
      }
      close();
    }
  }

  private forwarded(wallet: Wallet, came: readonly Move[], went: readonly Move[]) {
    const { chain, symbol, asset } = first(came);
    const isUnwrap = (move: Move) => {
      const from = this.wallets.get(move.from) as Wallet;
      return move.event === "unwrap" || isWrappedCoin(from.chain, from.address);
    };
    const bridged = came.filter(({ event }) => event === "bridge_arrival").length;
    const unwrapped = came.filter(isUnwrap).length;
    const senders = new Set(came.map((move) => move.from)).size;
    // One wallet that paid in several times is a customer or an employer as often as a stage.
    if (came.length > 1 && senders < this.config.minFanInSenders && bridged + unwrapped === 0)
      return;
    const variant =
      senders >= this.config.minFanInSenders
        ? "fan-in"
        : bridged > 0
          ? "bridge"
          : unwrapped > 0
            ? "unwrap"
            : "single inflow";
    const [received, sent] = [sum(came), sum(went)];
    const hundredths = (sent * 10_000n) / received;
    const share = `${hundredths / 100n}.${String(hundredths % 100n).padStart(2, "0")}`;
    const some = (n: number) => (came.length === 1 ? "" : `${count(n)} `);
    const how = [
      ...(bridged > 0 ? [`${some(bridged)}from a bridge`] : []),
      ...(unwrapped > 0 ? [`${some(unwrapped)}by unwrapping`] : []),
    ];
    const [from, until] = [first(came).ms, last(went).ms];
    this.add(
      "inflow-forwarding",
      asset,
      [wallet],
      [...came, ...went],
      [from, until],
      `${this.name(wallet.id)} received ${figure(received)} ${symbol} on ${CHAIN_NAME[chain]} in ${plural(came.length, "transfer")}${how.length > 0 ? ` (${listed(how)})` : ""} ${between(from, last(came).ms)}, then sent ${figure(sent)} ${symbol} in ${plural(went.length, "transfer")} by ${clock(until)} UTC, ${sent > received ? "more than came in" : `${share}% of it`}.`,
      [this.total("received", wallet.id, came), this.total("sent", wallet.id, went)],
      {
        variant,
        inflows: came.length,
        senders,
        bridgeArrivals: bridged,
        unwraps: unwrapped,
        percentSent: share,
        secondsAfterLastInflow: seconds(last(came), last(went)),
      },
    );
  }

  /** 6. A burst out that left next to nothing, said only where the case knows what was held. */
  private emptied(wallet: Wallet) {
    const { burstGapSeconds, emptiedPercent, leftBelow } = this.config;
    const below = coin(leftBelow);
    const moves = wallet.all.filter(({ asset }) => asset === COIN);
    const money = new Set([...wallet.in, ...wallet.out]);
    let run: Move[] = [];
    const close = () => {
      const out = run;
      run = [];
      if (out.length === 0) return;
      const sent = sum(out);
      const final = last(out);
      const [from, until] = [first(out).ms, final.ms];
      const after = this.byBalance(wallet, COIN, until, "after");
      const before = this.byBalance(wallet, COIN, from, "before");
      const ledger = this.byLedger(wallet, COIN, (move) => inOrder(move, final) <= 0);
      const left = after?.value ?? ledger ?? (before ? before.value - sent : undefined);
      if (left === undefined || left < 0n || left >= below) return;
      if (sent * 100n < (left + sent) * BigInt(emptiedPercent)) return;
      const basis = after
        ? "stated balance"
        : ledger !== undefined
          ? "complete ledger"
          : "opening balance";
      const { chain, symbol } = first(out);
      const rests =
        basis === "stated balance"
          ? `The case states a balance of ${figure(left)} ${symbol} at ${clock(after?.ms ?? until)} UTC.`
          : basis === "complete ledger"
            ? `By the case's ledger that left ${figure(left)} ${symbol}, before network fees.`
            : `The case states ${figure(before?.value ?? 0n)} ${symbol} at ${clock(before?.ms ?? from)} UTC, so that left ${figure(left)} ${symbol}, before network fees.`;
      // A ledger's answer rests on every transfer up to then, so it cites every one.
      const earlier =
        basis === "complete ledger" ? moves.filter((move) => inOrder(move, final) <= 0) : [];
      this.add(
        "near-complete-outflow",
        COIN,
        [wallet],
        [...earlier, ...out],
        [from, until],
        `${this.name(wallet.id)} sent ${figure(sent)} ${symbol} on ${CHAIN_NAME[chain]} in ${plural(out.length, "transfer")} ${between(from, until)}. ${rests}`,
        [this.total("sent", wallet.id, out)],
        { basis, left: figure(left), sent: figure(sent) },
        basis === "opening balance"
          ? [
              "The case doesn't say its ledger is complete: money that came in unrecorded would leave more.",
            ]
          : [],
      );
    };
    for (const move of moves) {
      // Bait that comes in is no new money, so it doesn't end a run.
      if (!money.has(move)) continue;
      const before = run.at(-1);
      if (move.to === wallet.id || (before && seconds(before, move) > burstGapSeconds)) close();
      if (move.from === wallet.id) run.push(move);
    }
    close();
  }
}

/** Deposits in a row, and what came in before the first of them. */
interface Run {
  deposits: Move[];
  after: Move[];
}

/** Something that connects two wallets, in words. A weak one is common between strangers. */
interface Signal {
  kind: string;
  words: string;
  weak: boolean;
  /** The transfers it rests on, besides the deposits. */
  moves: Move[];
}

interface Burst {
  wallet: Wallet;
  mixer: string;
  moves: Move[];
}

/** Every pattern the rules find in a case, in the order they began. */
export const detectPatterns = (
  index: CaseIndex,
  config: Partial<PatternConfig> = {},
): PatternFinding[] => new Detector(index, { ...DEFAULT_PATTERN_CONFIG, ...config }).run();

const found = new WeakMap<CaseIndex, readonly PatternFinding[]>();

/** A case's patterns by the default thresholds, worked out once per index until it changes. */
export function patternsOf(index: CaseIndex): readonly PatternFinding[] {
  let findings = found.get(index);
  if (!findings) {
    findings = detectPatterns(index);
    found.set(index, findings);
  }
  return findings;
}

/** Drops an index's patterns. The incremental index calls it when its transfers or wallets change. */
export const forgetPatterns = (index: CaseIndex): void => void found.delete(index);
