import { type CaseIndex, type GraphEdgeOf, isReported } from "@burn/case-model";
import { createWhen, type When } from "./when";

/**
 * BW-06-33: who stands behind each launch (ADR-045). A crew can use a fresh creator, paid by a
 * fresh wallet, every time, so this looks up to three transfers upstream of the creator for a
 * wallet that stands behind more than one launch.
 *
 * What it finds is derived, never "same owner": one wallet's money reached both creators, by the
 * transfers listed. Money only counts when it could have paid for the launch: every transfer is
 * dated, observed and more than zero, and none is later than the one it feeds or than the launch.
 * One that names no transaction counts, and a mark that can't do without it says so (ADR-031).
 */

/** How many transfers upstream of the creator it looks. */
export const CREW_STEPS = 3;
/**
 * A wallet that pays this many others in the case is a likely service (an exchange, a faucet). The
 * case only holds its own transfers, so a smaller count doesn't clear a wallet.
 */
export const SERVICE_PAYS = 25;

/**
 * Whether a launch can be traced upstream:
 * - `funded`: its creator was paid before it.
 * - `paid-after`: its creator was only paid after it.
 * - `undated-funds`: its creator was paid, but no transfer says when.
 * - `no-funds`: no payment to its creator is on record.
 * - `undated-launch`: the case doesn't say when it launched, so nothing can be before it.
 * - `unknown-creator`: the creator it names isn't a wallet the case has an address for.
 */
export type LaunchTrace =
  | "funded"
  | "paid-after"
  | "undated-funds"
  | "no-funds"
  | "undated-launch"
  | "unknown-creator";

export interface CrewLaunch {
  /** The token's node id. */
  id: string;
  label: string;
  /** Milliseconds since the epoch, or null when the case has no time for it. */
  time: number | null;
  /** The case gives only its day: `time` is that day's start in UTC. */
  dayOnly: boolean;
  /** Node ids. Two when two files name different creators. */
  creators: readonly string[];
  /** True when the case only says "creator or fee payer". */
  creatorUnsure: boolean;
  trace: LaunchTrace;
}

/** One launch a wallet stands behind. */
export interface CrewMark {
  launch: string;
  /** Transfers between the wallet and the creator; 0 when the wallet is the creator. */
  steps: number;
  /** Every way this short takes a transfer that names no transaction. */
  reported: boolean;
}

/** Why a wallet stands behind a launch. */
export interface CrewReason {
  /** The transfers (edge ids), from the wallet down to the creator; none when it is the creator. */
  path: readonly string[];
  /** The smallest transfer on the path, in lamports: dust says little. Null with no transfers. */
  least: bigint | null;
  /** How many of them name no transaction. */
  reported: number;
}

export interface Backer {
  id: string;
  label: string;
  /** In launch order. */
  marks: readonly CrewMark[];
  /** How many wallets it pays in this case. */
  pays: number;
  likelyService: boolean;
  /** Why it is marked as a service, or not, in words. */
  rule: string;
}

export interface CrewProjection {
  /** By time, then the undated. */
  launches: readonly CrewLaunch[];
  /** Wallets behind two launches or more: most launches first, then the nearest, likely services last. */
  backers: readonly Backer[];
  /** How many of the transfers it reads name no transaction. */
  reported: number;
  /** The transfers behind one mark, or null when the wallet doesn't stand behind the launch. */
  reason(wallet: string, launch: string): CrewReason | null;
}

/** Before every time: no payment is in time for it. */
const NEVER = Number.NEGATIVE_INFINITY;

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The earliest of the times a case gives. */
const earliest = (all: readonly (When | null)[]) =>
  all.reduce((first, when) => (first && (!when || first.time <= when.time) ? first : when), null);
/** The last moment something can have been. */
const latestOf = (when: When | null) => (when ? (when.day?.[1] ?? when.time) : NEVER);

/** A dated transfer, its ends by number. */
interface Payment {
  edge: string;
  from: number;
  to: number;
  time: number;
  /** The last moment it can have been: later than `time` when the case gives only the day. */
  until: number;
  units: bigint;
  reported: boolean;
}

/** A launch as the search reads it: its creators' wallets, and the latest each could be paid. */
interface Start {
  wallet: number;
  by: number;
}

export function projectCrew(index: CaseIndex): CrewProjection {
  const { graph } = index;
  const isWallet = (id: string) => graph.getNodeAttribute(id, "kind") === "wallet";

  // The search runs over numbers: a dense case has 100,000 transfers, and every launch walks them.
  const numbers = new Map<string, number>();
  const names: string[] = [];
  const wallets: boolean[] = [];
  const numberOf = (id: string) => {
    let number = numbers.get(id);
    if (number === undefined) {
      number = names.length;
      numbers.set(id, number);
      names.push(id);
      wallets.push(isWallet(id));
    }
    return number;
  };

  const payments: Payment[] = [];
  const whenAt = createWhen();
  const undated: { from: number; to: number }[] = [];
  let unsigned = 0;
  let someDayOnly = false;
  // Looked up once, not for each of the case's transfers.
  const namesNone = isReported;
  graph.forEachEdge((id, edge) => {
    if (edge.kind !== "funds") return;
    const { amount } = edge;
    if (edge.tier !== "observed" || amount.asset !== "SOL" || amount.units === 0n) return;
    if (edge.from === edge.to) return;
    const from = numberOf(edge.from);
    if (!wallets[from]) return;
    const to = numberOf(edge.to);
    const reported = namesNone(edge);
    if (reported) unsigned++;
    const when = whenAt(edge);
    if (when === null) undated.push({ from, to });
    else {
      // No list for the many that have a time: this runs for every transfer of the case.
      const time = when.day ? when.day[0] : when.time;
      const until = when.day ? when.day[1] : when.time;
      if (when.day) someDayOnly = true;
      payments.push({ edge: id, from, to, time, until, units: amount.units, reported });
    }
  });
  const paidUndated = new Set(undated.map(({ to }) => to));
  payments.sort((a, b) => a.time - b.time || byText(a.edge, b.edge));

  // A token's launches: one per creator the case names, at the earliest time it gives.
  type Launched = { when: When | null; unsure: boolean };
  const byToken = new Map<string, Map<string, Launched>>();
  for (const id of index.edgesByKind.get("launches") ?? []) {
    const edge = graph.getEdgeAttributes(id) as GraphEdgeOf<"launches">;
    const creators = byToken.get(edge.to) ?? new Map();
    byToken.set(edge.to, creators);
    const known = creators.get(edge.from);
    const when = whenAt(edge);
    const unsure = edge.role === "creator-or-fee-payer";
    creators.set(edge.from, {
      when: known ? earliest([known.when, when]) : when,
      unsure: known ? known.unsure && unsure : unsure,
    });
  }
  for (const creators of byToken.values())
    for (const id of creators.keys()) if (isWallet(id)) numberOf(id);

  // Each wallet's payments received, in time order: `ordered[first[w]]` up to `ordered[first[w + 1]]`.
  const size = names.length;
  const first = new Int32Array(size + 1);
  for (const { to } of payments) first[to + 1] = (first[to + 1] as number) + 1;
  for (let at = 0; at < size; at++)
    first[at + 1] = (first[at + 1] as number) + (first[at] as number);
  const ordered = new Int32Array(payments.length);
  const timeAt = new Float64Array(payments.length);
  // The same list unless some are known only by their day.
  const untilAt = someDayOnly ? new Float64Array(payments.length) : timeAt;
  const fromAt = new Int32Array(payments.length);
  const reportedAt = new Uint8Array(payments.length);
  const next = first.slice();
  payments.forEach(({ to, from, time, until, reported }, payment) => {
    const at = next[to] as number;
    next[to] = at + 1;
    ordered[at] = payment;
    timeAt[at] = time;
    untilAt[at] = until;
    fromAt[at] = from;
    reportedAt[at] = reported ? 1 : 0;
  });

  // How many wallets each pays: the payments come by receiver, so a new one is a new receiver.
  const pays = new Int32Array(size);
  const lastPaid = new Int32Array(size).fill(-1);
  const undatedTo = new Map<number, number[]>();
  for (const { from, to } of undated) {
    const list = undatedTo.get(to);
    if (list) list.push(from);
    else undatedTo.set(to, [from]);
  }
  let payers = 0;
  const paidBy = (from: number, to: number) => {
    if (lastPaid[from] === to) return;
    if (pays[from] === 0) payers++;
    lastPaid[from] = to;
    pays[from] = (pays[from] as number) + 1;
  };
  for (let to = 0; to < size; to++) {
    const end = first[to + 1] as number;
    for (let at = first[to] as number; at < end; at++) paidBy(fromAt[at] as number, to);
    for (const from of undatedTo.get(to) ?? []) paidBy(from, to);
  }

  // Per step: the latest each wallet's money could have left and still paid for the launch, and
  // where in `ordered` that payment is.
  const by = Array.from({ length: CREW_STEPS + 1 }, () => new Float64Array(size).fill(NEVER));
  const sent = Array.from({ length: CREW_STEPS + 1 }, () => new Int32Array(size));
  const levels: number[][] = Array.from({ length: CREW_STEPS + 1 }, () => []);
  /** The fewest steps each wallet was reached in, or -1, and the wallets reached, nearest first. */
  const steps = new Int8Array(size).fill(-1);
  const reached: number[] = [];
  const reach = (wallet: number, step: number) => {
    if (steps[wallet] !== -1) return;
    steps[wallet] = step;
    reached.push(wallet);
  };

  /**
   * Up from the creators one transfer at a time. At each step a wallet keeps its latest payment
   * that was still in time: the one that leaves the most room for the money that paid for it.
   * With `signed`, only transfers that name their transaction count.
   */
  const search = (starts: readonly Start[], signed = false) => {
    levels.forEach((level, step) => {
      for (const wallet of level) (by[step] as Float64Array)[wallet] = NEVER;
      level.length = 0;
    });
    for (const wallet of reached) steps[wallet] = -1;
    reached.length = 0;
    // An undated launch still has its creators, a step nothing can be before.
    for (const start of starts) {
      (by[0] as Float64Array)[start.wallet] = start.by;
      (levels[0] as number[]).push(start.wallet);
      reach(start.wallet, 0);
    }
    let payersReached = 0;
    for (let step = 1; step <= CREW_STEPS; step++) {
      // In a dense case every wallet that pays anyone is soon reached: nothing further is nearer.
      for (const wallet of levels[step - 1] as number[])
        if (steps[wallet] === step - 1 && pays[wallet]) payersReached++;
      if (payersReached === payers) break;
      const below = by[step - 1] as Float64Array;
      const latest = by[step] as Float64Array;
      const through = sent[step] as Int32Array;
      const level = levels[step] as number[];
      for (const to of levels[step - 1] as number[]) {
        const limit = below[to] as number;
        const end = first[to + 1] as number;
        for (let at = first[to] as number; at < end; at++) {
          if ((timeAt[at] as number) > limit) break;
          if (signed && reportedAt[at]) continue;
          // A payment known only by its day can have been as late as the launch, or the next one on.
          const until = untilAt[at] as number;
          const time = until > limit ? limit : until;
          const from = fromAt[at] as number;
          const known = latest[from] as number;
          if (time < known) continue;
          if (known === NEVER) {
            level.push(from);
            reach(from, step);
          }
          // Equal times: the payment whose edge id comes first, whatever order files load in.
          else if (
            time === known &&
            (ordered[through[from] as number] as number) <= (ordered[at] as number)
          )
            continue;
          latest[from] = time;
          through[from] = at;
        }
      }
    }
  };

  const startsOf = (creators: ReadonlyMap<string, Launched>, launched: When | null) =>
    [...creators].flatMap(([id, each]): Start[] => {
      const wallet = numbers.get(id);
      return wallet === undefined || !wallets[wallet]
        ? []
        : [{ wallet, by: latestOf(each.when ?? launched) }];
    });

  const launches: CrewLaunch[] = [];
  const startsByLaunch = new Map<string, readonly Start[]>();
  for (const [token, creators] of byToken) {
    const when = earliest([...creators.values()].map((each) => each.when));
    const starts = startsOf(creators, when);
    startsByLaunch.set(token, starts);
    let trace: LaunchTrace = "no-funds";
    if (starts.length === 0) trace = "unknown-creator";
    else if (when === null) trace = "undated-launch";
    else if (
      starts.some(({ wallet, by: limit }) => {
        const at = first[wallet] as number;
        return at < (first[wallet + 1] as number) && (timeAt[at] as number) <= limit;
      })
    )
      trace = "funded";
    else if (starts.some(({ wallet }) => paidUndated.has(wallet))) trace = "undated-funds";
    else if (starts.some(({ wallet }) => first[wallet] !== first[wallet + 1])) trace = "paid-after";
    launches.push({
      id: token,
      label: graph.getNodeAttribute(token, "label"),
      time: when?.time ?? null,
      dayOnly: when?.day !== undefined,
      creators: [...creators.keys()].sort(byText),
      creatorUnsure: [...creators.values()].some(({ unsure }) => unsure),
      trace,
    });
  }
  launches.sort(
    (a, b) =>
      (a.time ?? Number.POSITIVE_INFINITY) - (b.time ?? Number.POSITIVE_INFINITY) ||
      byText(a.id, b.id),
  );

  const marksOf = new Map<number, CrewMark[]>();
  for (const { id: launch } of launches) {
    const starts = startsByLaunch.get(launch) ?? [];
    const signed = new Map<number, number>();
    if (unsigned > 0) {
      search(starts, true);
      for (const wallet of reached) signed.set(wallet, steps[wallet] as number);
    }
    search(starts);
    for (const wallet of reached) {
      const step = steps[wallet] as number;
      const reported = unsigned > 0 && signed.get(wallet) !== step;
      const mark = { launch, steps: step, reported };
      const marks = marksOf.get(wallet);
      if (marks) marks.push(mark);
      else marksOf.set(wallet, [mark]);
    }
  }

  /** All its steps together: of two wallets behind as many launches, the nearer comes first. */
  const distance = new Map<string, number>();
  const backers = [...marksOf]
    .filter(([, marks]) => marks.length > 1)
    .map(([wallet, marks]): Backer => {
      const id = names[wallet] as string;
      const count = pays[wallet] as number;
      distance.set(
        id,
        marks.reduce((sum, mark) => sum + mark.steps, 0),
      );
      const likelyService = count >= SERVICE_PAYS;
      const words = `Pays ${count} ${count === 1 ? "wallet" : "wallets"} in this case`;
      return {
        id,
        label: graph.getNodeAttribute(id, "label"),
        marks,
        pays: count,
        likelyService,
        rule: likelyService ? `${words}: likely a service` : words,
      };
    })
    .sort(
      (a, b) =>
        Number(a.likelyService) - Number(b.likelyService) ||
        b.marks.length - a.marks.length ||
        (distance.get(a.id) as number) - (distance.get(b.id) as number) ||
        byText(a.id, b.id),
    );

  const reason = (id: string, launch: string): CrewReason | null => {
    const starts = startsByLaunch.get(launch);
    const from = numbers.get(id);
    if (!starts || from === undefined) return null;
    search(starts);
    const nearest = steps[from] as number;
    if (nearest === -1) return null;
    // As near by transfers that all name their transaction: those are the better reason.
    if (unsigned > 0) {
      search(starts, true);
      if (steps[from] !== nearest) search(starts);
    }
    let wallet = from;
    let reported = 0;
    const path: string[] = [];
    let least: bigint | null = null;
    for (let step = nearest; step > 0; step--) {
      const through = (sent[step] as Int32Array)[wallet] as number;
      const payment: Payment | undefined = payments[ordered[through] as number];
      if (!payment) return null;
      path.push(payment.edge);
      if (payment.reported) reported++;
      if (least === null || payment.units < least) least = payment.units;
      wallet = payment.to;
    }
    return { path, least, reported };
  };
  return { launches, backers, reported: unsigned, reason };
}
