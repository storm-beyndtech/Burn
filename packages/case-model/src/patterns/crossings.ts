import type { BridgeRecord } from "../graph/types";
import { CHAIN_NAME, chainKey, readChain } from "../schema/chain";
import {
  between,
  byText,
  clock,
  coin,
  count,
  type Findings,
  figure,
  first,
  inOrder,
  last,
  type Move,
  plural,
  sum,
  type Wallet,
} from "./moves";
import type { PatternTotal } from "./types";

/**
 * Crossings (ADR-051): money into a bridge or a cross-chain swap service, and what it paid out on
 * the far side. The two are joined by the service's own record and by nothing else: an id it gives
 * both, or a payout whose memo carries the deposit's hash. A near time or a near amount joins
 * nothing, and is never offered as a guess. A side with no record stays unmatched and says so.
 */

/** What a THORChain memo says. Any service that writes memos the same way is read the same way. */
export type Memo =
  | { says: "swap"; asset: string; to: string; refundTo?: string }
  | { says: "payout" | "refund"; of: string };

/** The names THORChain's documents give a chain's own coin, in short. */
const SHORT_ASSETS: Readonly<Record<string, string>> = {
  r: "THOR.RUNE",
  rune: "THOR.RUNE",
  a: "AVAX.AVAX",
  b: "BTC.BTC",
  c: "BCH.BCH",
  d: "DOGE.DOGE",
  e: "ETH.ETH",
  f: "BASE.ETH",
  g: "GAIA.ATOM",
  l: "LTC.LTC",
  p: "POL.POL",
  s: "BSC.BNB",
  tr: "TRON.TRX",
  x: "XRP.XRP",
};
const FAR_CHAIN: Readonly<Record<string, string>> = {
  THOR: "THORChain",
  AVAX: "Avalanche",
  BTC: "Bitcoin",
  BCH: "Bitcoin Cash",
  DOGE: "Dogecoin",
  ETH: "Ethereum",
  BASE: "Base",
  GAIA: "Cosmos",
  LTC: "Litecoin",
  POL: "Polygon",
  BSC: "BNB Chain",
  TRON: "Tron",
  XRP: "the XRP Ledger",
  SOL: "Solana",
};

/** Reads a memo, or gives undefined for one that says none of this. */
export function readMemo(memo: string): Memo | undefined {
  const [word = "", asset = "", to = ""] = memo.trim().split(":");
  const says = word.toLowerCase();
  if ((says === "out" || says === "refund") && asset)
    return { says: says === "out" ? "payout" : "refund", of: asset };
  if (!["swap", "s", "=", "=<"].includes(says) || !asset || !to) return undefined;
  const [address = "", refundTo] = to.split("/");
  if (!address) return undefined;
  return {
    says: "swap",
    asset: SHORT_ASSETS[asset.toLowerCase()] ?? asset,
    to: address,
    ...(refundTo && { refundTo }),
  };
}

/** A transaction as a memo writes it: hex with no `0x`, in either case. Base58 keeps its case. */
const txKey = (tx: string) => {
  const hex = /^(?:0x)?([0-9a-f]{64})$/i.exec(tx.trim())?.[1];
  return hex ? hex.toLowerCase() : tx.trim();
};
/** An address to compare: hex and bech32 read the same in either case, base58 doesn't. */
const addressKey = (address: string) =>
  /^(?:0x[0-9a-f]{40}|[a-z]{1,10}1[02-9ac-hj-np-z]{20,})$/i.test(address)
    ? address.toLowerCase()
    : address;
const idKey = (id: string) => chainKey(id.trim());

/** One side of a crossing: a transfer in the case, or the transaction a record names on another chain. */
interface Side {
  service: string;
  way: "in" | "out";
  id: string | undefined;
  memo: Memo | undefined;
  /** The chain as a reader knows it, the transaction, and who sent it in or was paid. */
  chain: string;
  tx: string;
  address: string;
  value: bigint | undefined;
  symbol: string | undefined;
  ms: number | undefined;
  /** The transfer, or null when a case can't hold it. */
  move: Move | null;
  /** The transfer whose record named it, for a side a case can't hold. */
  told: Move;
  wrong?: string;
}

const readSides = (move: Move, bridge: BridgeRecord, wallets: Findings["wallets"]): Side[] => {
  const service = bridge.service.trim();
  const address = (id: string) => (wallets.get(id) as Wallet).address;
  const memoOf = (written: string | undefined, way: Side["way"]) => {
    const memo = written === undefined ? undefined : readMemo(written);
    const fits = memo === undefined || (memo.says === "swap") === (way === "in");
    return {
      memo: fits ? memo : undefined,
      ...(!fits && {
        wrong: `Its memo is one the service writes on the other side of a swap, so the record contradicts itself.`,
      }),
    };
  };
  const own: Side = {
    service,
    way: bridge.side,
    id: bridge.id && idKey(bridge.id),
    ...memoOf(bridge.memo, bridge.side),
    chain: CHAIN_NAME[move.chain],
    tx: move.tx,
    address: address(bridge.side === "in" ? move.from : move.to),
    value: move.value,
    symbol: move.symbol,
    ms: move.ms,
    move,
    told: move,
  };
  const { other } = bridge;
  if (!other) return [own];
  const way = bridge.side === "in" ? "out" : "in";
  const known = readChain(other.chain);
  return [
    own,
    {
      service,
      way,
      id: other.id && idKey(other.id),
      ...memoOf(other.memo, way),
      chain: known ? CHAIN_NAME[known] : other.chain.trim(),
      tx: chainKey(other.tx),
      address: other.address,
      value: other.amount === undefined ? undefined : coin(other.amount),
      symbol: other.asset,
      ms: other.time === undefined ? undefined : Date.parse(other.time),
      move: null,
      told: move,
    },
  ];
};

/** A deposit with everything that names it as its own, or why nothing does. */
interface Crossing {
  deposit: Side;
  payouts: { side: Side; by: "hash" | "id"; refund: boolean }[];
}

/** Why a side is left over: for one, and for several of the same kind. */
interface Reason {
  words: string;
  many: string;
}
const NOTHING: Reason = {
  words: "The case holds no id and no memo for it.",
  many: "The case holds no id and no memo for them.",
};
const EACH = "Each has its reason on its own transaction.";

/** Joins the sides, and gives every side left over its reason. */
function match(sides: readonly Side[], clockSeconds: number) {
  const service = (side: Side) => side.service.toLowerCase();
  const group = (list: readonly Side[], keyOf: (side: Side) => string | undefined) => {
    const groups = new Map<string, Side[]>();
    for (const side of list) {
      const key = keyOf(side);
      if (key === undefined) continue;
      const same = groups.get(key);
      if (same) same.push(side);
      else groups.set(key, [side]);
    }
    return groups;
  };
  const ins = sides.filter(({ way }) => way === "in");
  const outs = sides.filter(({ way }) => way === "out");
  const byTx = group(ins, (side) => `${service(side)}|${txKey(side.tx)}`);
  const idOf = (side: Side) => (side.id ? `${service(side)}|${side.id}` : undefined);
  const [insById, outsById] = [group(ins, idOf), group(outs, idOf)];
  /** One id on several transfers, as a deposit address used twice has, pairs none of them. */
  const isShared = (side: Side) => {
    const id = idOf(side);
    return (
      id !== undefined &&
      ((insById.get(id)?.length ?? 0) > 1 || (outsById.get(id)?.length ?? 0) > 1)
    );
  };
  const shared = (side: Side): Reason => ({
    words: `More than one transfer on a side carries the id ${side.id}, so the record doesn't say which go together.`,
    many: "More than one transfer on a side carries the same id, so the record doesn't say which go together.",
  });

  const crossings = new Map<Side, Crossing>();
  const loose = new Map<Side, Reason>();
  const disputed = new Map<Side, Reason>();
  /** The deposit a payout's record names, or why it names none. */
  const depositOf = (out: Side): { deposit: Side; by: "hash" | "id" } | Reason => {
    const { memo, id } = out;
    if (out.wrong) return { words: out.wrong, many: EACH };
    if (memo && memo.says !== "swap") {
      const [deposit, ...others] = byTx.get(`${service(out)}|${txKey(memo.of)}`) ?? [];
      if (others.length > 0)
        return {
          words: `Its memo names the deposit ${memo.of}, and ${count(others.length + 1)} transfers in that transaction went into the service, so the record doesn't say which.`,
          many: EACH,
        };
      return deposit
        ? { deposit, by: "hash" }
        : {
            words: `Its memo names the deposit ${memo.of}, which the case doesn't hold.`,
            many: "Each memo names a deposit the case doesn't hold.",
          };
    }
    if (!id) return NOTHING;
    if (isShared(out)) return shared(out);
    const deposit = insById.get(idOf(out) as string)?.[0];
    return deposit
      ? { deposit, by: "id" }
      : {
          words: `No deposit with its id ${id} is in the case.`,
          many: "Each carries an id that no deposit in the case has.",
        };
  };
  for (const out of outs) {
    const found = depositOf(out);
    if (!("deposit" in found)) {
      loose.set(out, found);
      continue;
    }
    const { deposit, by } = found;
    const refund = out.memo?.says === "refund";
    const against = contradiction(deposit, out, refund, clockSeconds);
    if (against) {
      loose.set(out, {
        words: `Its record names the deposit ${deposit.tx}, but ${against}`,
        many: EACH,
      });
      disputed.set(deposit, {
        words: `The payout ${out.tx} names it, but ${against}`,
        many: EACH,
      });
      continue;
    }
    const crossing = crossings.get(deposit) ?? { deposit, payouts: [] };
    crossing.payouts.push({ side: out, by, refund });
    crossings.set(deposit, crossing);
  }
  for (const side of ins) {
    if (crossings.has(side)) continue;
    loose.set(
      side,
      side.wrong
        ? { words: side.wrong, many: EACH }
        : (disputed.get(side) ??
            (isShared(side)
              ? shared(side)
              : side.memo
                ? {
                    words: "No payout that carries its hash is in the case.",
                    many: "No payout that carries any of their hashes is in the case.",
                  }
                : side.id
                  ? {
                      words: `No payout with its id ${side.id} is in the case.`,
                      many: "Each carries an id that no payout in the case has.",
                    }
                  : NOTHING)),
    );
  }
  return { crossings: [...crossings.values()], loose };
}

/** What in two records can't both be true. Then one of them is wrong, and Burn can't say which. */
function contradiction(
  deposit: Side,
  out: Side,
  refund: boolean,
  clockSeconds: number,
): string | undefined {
  const { memo } = deposit;
  if (memo?.says === "swap") {
    const named = refund ? (memo.refundTo ?? deposit.address) : memo.to;
    if (addressKey(named) !== addressKey(out.address))
      return `the deposit ${refund ? "is to be refunded to" : "asks to be paid out to"} ${named} and the money went to ${out.address}.`;
  }
  if (out.ms !== undefined && deposit.ms !== undefined && out.ms < deposit.ms - clockSeconds * 1000)
    return `the deposit came ${count(Math.round((deposit.ms - out.ms) / 1000))} seconds after the payout.`;
  return undefined;
}

/** Every crossing a case has a record for, and every deposit or arrival that has none. */
export function sayCrossings(out: Findings) {
  const { wallets, config } = out;
  const moves = [...wallets.values()].flatMap((wallet) => wallet.out).sort(inOrder);
  const sides = moves.flatMap((move) => (move.bridge ? readSides(move, move.bridge, wallets) : []));
  // A transaction the case holds as a transfer says more than another's word about it, and two
  // transfers can both name one far side.
  const place = ({ way, tx, address }: Side) => `${way}|${txKey(tx)}|${addressKey(address)}`;
  const seen = new Set(sides.filter(({ move }) => move).map(place));
  const once = sides.filter((side) => {
    if (side.move) return true;
    const key = place(side);
    return !seen.has(key) && seen.add(key);
  });
  const { crossings, loose } = match(once, config.chainClockSeconds);
  matched(out, crossings);
  unmatched(out, loose);
  arrivals(
    out,
    moves.filter(({ event, bridge }) => event === "bridge_arrival" && !bridge),
  );
}

const nodeFor = (out: Findings, side: Side) =>
  side.move ? out.wallets.get(side.way === "in" ? side.move.from : side.move.to) : undefined;
const amountOf = ({ value, symbol }: Side) =>
  value === undefined
    ? "an amount the record doesn't give"
    : `${figure(value)} ${symbol ?? ""}`.trim();
const whenOf = ({ ms }: Side) => (ms === undefined ? "" : ` at ${clock(ms)} UTC`);

/** Amounts of one asset added up, or nothing when a record leaves one out. */
const together = (sides: readonly Side[]) =>
  sides.some(({ value }) => value === undefined)
    ? undefined
    : `${figure(sides.reduce((total, { value }) => total + (value as bigint), 0n))} ${sides[0]?.symbol ?? ""}`.trim();

function groupsOf<T>(items: readonly T[], keyOf: (item: T) => string): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const same = groups.get(key);
    if (same) same.push(item);
    else groups.set(key, [item]);
  }
  return [...groups].sort(([a], [b]) => byText(a, b));
}

/** The case's own transfers, each in the asset it moved. */
function totalsOf(out: Findings, sides: readonly Side[]): PatternTotal[] {
  const moves = sides.flatMap(({ move }) => move ?? []);
  return groupsOf(moves, (move) => `${move.bridge?.side}|${move.chain}|${move.asset}`).map(
    ([, same]) => {
      const { bridge, from, to } = first(same);
      return bridge?.side === "in"
        ? out.total("deposited", from, same)
        : out.total("received", to, same);
    },
  );
}

/** A deposit and what it became, grouped by who sent it, the service, and where it was paid out. */
function matched(out: Findings, crossings: readonly Crossing[]) {
  const pairs = crossings.flatMap(({ deposit, payouts }) =>
    payouts.map((payout) => ({ deposit, ...payout })),
  );
  const groups = groupsOf(pairs, ({ deposit, side, refund, by }) =>
    [
      deposit.service.toLowerCase(),
      deposit.chain,
      addressKey(deposit.address),
      deposit.symbol,
      side.chain,
      addressKey(side.address),
      side.symbol,
      refund,
      by,
    ].join("|"),
  );
  for (const [key, group] of groups) {
    group.sort((a, b) => inOrder(a.side.told, b.side.told) || byText(a.side.tx, b.side.tx));
    const deposits = [...new Set(group.map(({ deposit }) => deposit))];
    const payouts = group.map(({ side }) => side);
    const [{ deposit, side, refund, by }] = group as [(typeof group)[number]];
    const cited = [...deposits, ...payouts].flatMap(({ move }) => move ?? []);
    const times = [...deposits, ...payouts].flatMap(({ ms }) => ms ?? []);
    const [from, until] = [Math.min(...times), Math.max(...times)];
    const one = group.length === 1;
    const notes: Record<string, string> = {};
    for (const pair of group) {
      const words = `${amountOf(pair.deposit)} went into ${pair.deposit.service} on ${pair.deposit.chain}${whenOf(pair.deposit)} in ${pair.deposit.tx}, and ${amountOf(pair.side)} ${refund ? "came back" : "came out"} to ${pair.side.address} on ${pair.side.chain}${whenOf(pair.side)} in ${pair.side.tx}. ${by === "hash" ? `The ${refund ? "refund" : "payout"}'s memo carries the deposit's hash.` : `Both carry the service's id ${pair.side.id}.`}`;
      for (const { move } of [pair.deposit, pair.side])
        if (move) {
          const node = txNode(move);
          notes[node] = notes[node] ? `${notes[node]} ${words}` : words;
        }
    }
    const far = [deposit, side].filter(({ move }) => move === null);
    const more = group.filter(
      ({ deposit: d, side: s }) =>
        d.symbol === s.symbol &&
        d.value !== undefined &&
        s.value !== undefined &&
        s.value > d.value,
    ).length;
    const subjects = [...new Set([deposit, side].flatMap((each) => nodeFor(out, each) ?? []))];
    const [paidIn, paidOut] = [together(deposits), together(payouts)];
    out.add(
      "bridge-crossing",
      `matched:${key}`,
      subjects,
      cited,
      [from, until],
      `${short(out, deposit)} paid ${paidIn ?? "amounts the record doesn't give"} into ${deposit.service} on ${deposit.chain} in ${plural(deposits.length, "transfer")} ${spanOf(deposits)}, and ${paidOut ?? "amounts the record doesn't give"} ${refund ? "came back" : "came out"} to ${side.address} on ${side.chain} in ${plural(payouts.length, "transfer")}${spanOf(payouts) ? ` ${spanOf(payouts)}` : ""}. ${
        by === "hash"
          ? one
            ? `The ${refund ? "refund" : "payout"}'s memo carries the deposit's hash.`
            : `Each ${refund ? "refund" : "payout"}'s memo carries its deposit's hash.`
          : one
            ? "Both sides carry the same id from the service."
            : "Each pair carries one id from the service."
      }`,
      totalsOf(out, [...deposits, ...payouts]),
      {
        variant: refund ? "refund" : "matched",
        service: deposit.service,
        matchedBy: by === "hash" ? "deposit hash" : "service id",
        deposits: deposits.length,
        payouts: payouts.length,
        toChain: side.chain,
        paidOut: paidOut ?? null,
      },
      [
        ...(far.length > 0
          ? [
              `The ${far[0] === side ? (refund ? "refund" : "payout") : "deposit"} side is on ${far[0]?.chain} and is as the case's record states it: it is no transfer in the case.`,
            ]
          : []),
        ...(by === "hash" && deposits.some(({ memo }) => !memo)
          ? ["A deposit's own memo isn't in the case, so where it asked to be paid wasn't checked."]
          : []),
        ...(more > 0
          ? [
              `${plural(more, "payout")} of the same asset ${more === 1 ? "is" : "are"} larger than the deposit.`,
            ]
          : []),
      ],
      notes,
    );
  }
}

const txNode = (move: Move) => `tx:${move.chain}:${move.tx}`;
const short = (out: Findings, side: Side) => {
  const wallet = nodeFor(out, side);
  return wallet ? out.name(wallet.id) : side.address;
};
const spanOf = (sides: readonly Side[]) => {
  const times = sides.flatMap(({ ms }) => ms ?? []);
  return times.length === 0 ? "" : between(Math.min(...times), Math.max(...times));
};

/** What went in or came out and has no other side the record names. */
function unmatched(out: Findings, loose: ReadonlyMap<Side, Reason>) {
  const named = ({ memo }: Side) => (memo?.says === "swap" ? memo : undefined);
  // The far side of a crossing that didn't match is told with the transfer that named it.
  const own = [...loose].filter(([side]) => side.move);
  const groups = groupsOf(own, ([side]) =>
    [
      side.way,
      side.service.toLowerCase(),
      side.chain,
      addressKey(side.address),
      side.symbol,
      named(side)?.asset,
      addressKey(named(side)?.to ?? ""),
    ].join("|"),
  );
  for (const [key, group] of groups) {
    const sides = group.map(([side]) => side);
    const moves = sides.map(({ move }) => move as Move).sort(inOrder);
    const [side] = sides as [Side];
    const subject = nodeFor(out, side) as Wallet;
    const memo = named(side);
    const [from, until] = [first(moves).ms, last(moves).ms];
    const notes: Record<string, string> = {};
    const reasons: Reason[] = [];
    for (const [each, reason] of group) {
      // What the record says of the far side, and why that wasn't enough.
      const told = [...loose].find(([far]) => !far.move && far.told === each.told);
      const why = told
        ? {
            words: `The case names ${told[0].tx} on ${told[0].chain} as the other side. ${told[1].words}`,
            many: `The case names a transaction on ${told[0].chain} as each one's other side. ${told[1].many}`,
          }
        : reason;
      notes[txNode(each.move as Move)] = `Unmatched: ${why.words}`;
      reasons.push(why);
    }
    const [only, ...others] = new Set(reasons.map(({ many }) => many));
    const chain = memo && FAR_CHAIN[memo.asset.split(".")[0]?.toUpperCase() ?? ""];
    const it = sides.length === 1 ? "it is" : "they are";
    out.add(
      "bridge-crossing",
      `unmatched:${key}`,
      [subject],
      moves,
      [from, until],
      `${out.name(subject.id)} ${side.way === "in" ? "paid" : "received"} ${figure(sum(moves))} ${first(moves).symbol} ${side.way === "in" ? "into" : "from"} ${side.service} on ${side.chain} in ${plural(moves.length, "transfer")} ${between(from, until)}${memo ? `, with ${sides.length === 1 ? "a memo" : "memos"} asking for ${memo.asset} at ${memo.to}${chain ? ` on ${chain}` : ""}` : ""}. The case shows no other side by the service's record, so ${it} unmatched.`,
      totalsOf(out, sides),
      {
        variant: side.way === "in" ? "unmatched deposit" : "unmatched payout",
        service: side.service,
        transfers: moves.length,
        asksFor: memo?.asset ?? null,
        payoutAddress: memo?.to ?? null,
      },
      [
        reasons.length === 1
          ? (reasons[0] as Reason).words
          : others.length === 0 && only
            ? only
            : EACH,
      ],
      notes,
    );
  }
}

/** Money the case says came from a bridge, with nothing the bridge recorded. */
function arrivals(out: Findings, moves: readonly Move[]) {
  for (const [key, group] of groupsOf(moves, (move) => `${move.to}|${move.asset}`)) {
    const subject = out.wallets.get(first(group).to) as Wallet;
    const [from, until] = [first(group).ms, last(group).ms];
    const { chain, symbol, to } = first(group);
    out.add(
      "bridge-crossing",
      `arrival:${key}`,
      [subject],
      group,
      [from, until],
      `${out.name(to)} received ${figure(sum(group))} ${symbol} on ${CHAIN_NAME[chain]} in ${plural(group.length, "transfer")} the case calls ${group.length === 1 ? "a bridge arrival" : "bridge arrivals"}, ${between(from, until)}. The case holds no record from the bridge, so the other side is unmatched.`,
      [out.total("received", to, group)],
      {
        variant: "unmatched payout",
        service: null,
        transfers: group.length,
        asksFor: null,
        payoutAddress: null,
      },
      [`No deposit is suggested by time or amount.`],
    );
  }
}
