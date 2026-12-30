import type { CaseIndex } from "../graph/index";
import type { Chain } from "../schema/chain";
import {
  between,
  byText,
  clock,
  coin,
  count,
  type Findings,
  type Funds,
  figure,
  first,
  inOrder,
  lag,
  last,
  listed,
  type Move,
  moveOf,
  PLACES,
  playsPart,
  plural,
  sum,
  unplaced,
  type Wallet,
} from "./moves";
import { knownToken } from "./registry";
import type { PatternConfig, PatternTotal } from "./types";

/**
 * The lookalike filter (ADR-051). Someone makes an address that starts and ends like one a wallet
 * has just dealt with, and puts it in that wallet's history: a speck of money from it, a transfer
 * of nothing to it, or a made-up token in the figure that was just paid. This finds those transfers
 * and keeps them from every other rule.
 *
 * Hiding a real payment is worse than keeping a speck, so a transfer is set aside only when the
 * address is a near-copy of one the wallet really dealt with, a short time before, and the transfer
 * itself could not have paid anyone. Money a wallet sent to a near-copy stays money: that is what a
 * lookalike is for, and it is the last thing a trace should lose.
 */
export interface SetAside {
  move: Move;
  /** The wallet whose history it is in, and the address that copies another. */
  wallet: string;
  lookalike: string;
  kind: "dust" | "nothing" | "token";
  /** The address it copies and the last real transfer with it before; absent when only the case says so. */
  copies?: { address: string; start: number; end: number; real: Move };
  /** The case itself marks it as dust, or the address as a lookalike. */
  marked: boolean;
}

export interface Lookalikes {
  /** By the transfer's edge. */
  setAside: ReadonlyMap<string, SetAside>;
}

/**
 * How much of an address has to match. By chance alone that is about 1 in 270 million for two hex
 * addresses, and rarer in base58, whose characters say more.
 */
const LIKENESS = {
  hex: { start: 3, end: 3, both: 7 },
  base58: { start: 3, end: 1, both: 5 },
} as const;

const digits = (address: string) => (address.startsWith("0x") ? address.slice(2) : address);

/** How many characters two addresses share at each end, when that is enough to pass for the other. */
export function likeness(one: string, other: string): { start: number; end: number } | null {
  if (one === other || one.startsWith("0x") !== other.startsWith("0x")) return null;
  const least = one.startsWith("0x") ? LIKENESS.hex : LIKENESS.base58;
  const [a, b] = [digits(one), digits(other)];
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return start >= least.start && end >= least.end && start + end >= least.both
    ? { start, end }
    : null;
}
/** Both kinds of address need this many at the start, so it finds the few worth comparing. */
const stem = (address: string) => digits(address).slice(0, 3);

const worth = ({ amount }: Funds) => amount.units * 10n ** BigInt(PLACES - amount.decimals);
/** A token's contract, where the source gives one: a ticker is a name and not a token. */
const isContract = (asset: string) => asset.startsWith("0x") || asset.length >= 32;
/** What an asset is, when that is known: a coin or a ticker as the source writes it, or a known token. */
const priced = (chain: Chain, asset: string) =>
  isContract(asset) ? knownToken(chain, asset) : asset;
/** Two figures a reader would take for one: the same to nine digits. */
const sameFigure = (a: bigint, b: bigint) =>
  a > 0n && b > 0n && (a > b ? a - b : b - a) * 1_000_000_000n <= a;

/**
 * A real transfer between a wallet and another address: one the wallet sent, or one that came in an
 * asset that is known and was no speck. Anyone can send a wallet a token they made up.
 */
interface Dealing {
  other: string;
  address: string;
  move: Move;
}

/** Every transfer to leave out of the rules, and why. */
export function findLookalikes(index: CaseIndex, config: PatternConfig): Lookalikes {
  const { graph } = index;
  const ceilings = new Map(
    Object.entries(config.dustAtMost).map(([symbol, amount]) => [symbol, coin(amount)]),
  );
  /** Whether an amount is a speck. Undefined for an asset the rules don't know. */
  const isSpeck = (funds: Funds): boolean | undefined => {
    if (funds.amount.units === 0n) return true;
    const ceiling = ceilings.get(priced(funds.amount.chain, funds.amount.asset) ?? "");
    return ceiling === undefined ? undefined : worth(funds) <= ceiling;
  };
  const marks = new Map<string, boolean>();
  const isMarked = (wallet: string) => {
    let marked = marks.get(wallet);
    if (marked === undefined) {
      const node = graph.getNodeAttributes(wallet);
      marked = node.kind === "wallet" && playsPart(node.part, config.lookalikeParts);
      marks.set(wallet, marked);
    }
    return marked;
  };
  const addressOf = (wallet: string) => {
    const node = graph.getNodeAttributes(wallet);
    return node.kind === "wallet" ? node.address : "";
  };

  // Which addresses could pass for another of the case's. A desk with ten thousand wallets most often
  // has none, and then there is nothing to look for but what the case marks itself.
  const byStem = new Map<string, { id: string; address: string }[]>();
  const alike = new Set<string>();
  for (const id of index.nodesByKind.get("wallet") ?? []) {
    const node = graph.getNodeAttributes(id);
    if (node.kind !== "wallet" || !config.linkChains.includes(node.chain)) continue;
    const key = `${node.chain}|${stem(node.address)}`;
    const same = byStem.get(key);
    if (!same) {
      byStem.set(key, [{ id, address: node.address }]);
      continue;
    }
    for (const other of same)
      if (likeness(node.address, other.address)) alike.add(id).add(other.id);
    same.push({ id, address: node.address });
  }

  // What could be bait: specks, nothing at all, and tokens the rules don't know.
  const suspects: { funds: Funds; move: Move }[] = [];
  /** The wallets and starts of address worth a second look, and the tokens nobody knows. */
  const wanted = new Set<string>();
  const strange = new Set<string>();
  const place = (wallet: string, other: string) => `${wallet}|${stem(addressOf(other))}`;
  for (const edge of index.edgesByKind.get("funds") ?? []) {
    const funds = graph.getEdgeAttributes(edge) as Funds;
    if (!config.linkChains.includes(funds.amount.chain)) continue;
    const [from, to] = [graph.source(edge), graph.target(edge)];
    const marked = funds.dust === true || isMarked(from);
    if (!marked && !alike.has(from) && !alike.has(to)) continue;
    const speck = isSpeck(funds);
    if (from === to || unplaced(funds) !== null || (speck === false && !marked)) continue;
    suspects.push({ funds, move: moveOf(edge, funds, from, to) });
    wanted.add(place(from, to)).add(place(to, from));
    if (speck === undefined) strange.add(funds.amount.asset);
  }
  const setAside = new Map<string, SetAside>();
  if (suspects.length === 0) return { setAside };

  // Who those wallets really dealt with whose address starts the same way, in order.
  suspects.sort((a, b) => inOrder(a.move, b.move));
  const dealings = new Map<string, Dealing[]>();
  const tokensIn = new Map<string, Move[]>();
  for (const edge of index.edgesByKind.get("funds") ?? []) {
    const funds = graph.getEdgeAttributes(edge) as Funds;
    const { chain, asset } = funds.amount;
    if (!config.linkChains.includes(chain) || funds.dust === true) continue;
    const speck = isSpeck(funds);
    if (speck === true) continue;
    const [from, to] = [graph.source(edge), graph.target(edge)];
    const [sent, came] = [place(from, to), place(to, from)];
    const isNear = wanted.has(sent) || (speck === false && wanted.has(came));
    if (!isNear && !strange.has(asset)) continue;
    if (from === to || unplaced(funds) !== null) continue;
    const move = moveOf(edge, funds, from, to);
    const add = (key: string, other: string) => {
      if (!wanted.has(key)) return;
      const list = dealings.get(key);
      const dealing = { other, address: addressOf(other), move };
      if (list) list.push(dealing);
      else dealings.set(key, [dealing]);
    };
    add(sent, to);
    if (speck === false) add(came, from);
    if (strange.has(asset)) {
      const list = tokensIn.get(`${to}|${asset}`);
      if (list) list.push(move);
      else tokensIn.set(`${to}|${asset}`, [move]);
    }
  }
  for (const list of dealings.values())
    list.sort((a, b) => inOrder(a.move, b.move) || byText(a.other, b.other));

  /** The last real transfer, not long before, with an address this one could pass for. */
  const copied = (wallet: string, other: string, before: Move) => {
    const address = addressOf(other);
    let found: SetAside["copies"];
    for (const dealing of dealings.get(place(wallet, other)) ?? []) {
      const { move } = dealing;
      if (inOrder(move, before) >= 0) break;
      if (setAside.has(move.edge)) continue;
      // It has dealt with this address itself: whatever it looks like, it is no stranger.
      if (dealing.other === other && !isMarked(other)) return undefined;
      if (before.ms - move.ms > config.lookalikeWindowSeconds * 1000) continue;
      const like = likeness(address, dealing.address);
      if (like && !isMarked(dealing.other))
        found = { address: dealing.address, ...like, real: move };
    }
    return found;
  };

  for (const { funds, move } of suspects) {
    const { edge, from, to } = move;
    const speck = isSpeck(funds);
    /** A token nobody knows, that was never in this wallet, in the figure of the payment it follows. */
    const isMadeUp = (wallet: string, real: Move) =>
      isContract(move.asset) &&
      priced(move.chain, move.asset) === undefined &&
      move.asset !== real.asset &&
      sameFigure(move.value, real.value) &&
      // Its own readable name is a claim to be some other token: only the real one's is a disguise.
      (move.symbol === move.asset || move.symbol === real.symbol) &&
      !(tokensIn.get(`${wallet}|${move.asset}`) ?? []).some(
        (came) => came.from !== from && inOrder(came, move) < 0,
      );
    const isSmallBeside = (real: Move) =>
      speck === undefined &&
      move.asset === real.asset &&
      move.value * BigInt(config.dustBeside) <= real.value;

    let aside: SetAside | undefined;
    // What came from the near-copy, then what seems to have gone to it.
    for (const [wallet, lookalike] of [
      [to, from],
      [from, to],
    ] as const) {
      const copies = copied(wallet, lookalike, move);
      if (!copies) continue;
      const kind =
        funds.amount.units === 0n
          ? "nothing"
          : wallet === to && (speck || isSmallBeside(copies.real))
            ? "dust"
            : isMadeUp(wallet, copies.real)
              ? "token"
              : undefined;
      if (!kind) continue;
      aside = { move, wallet, lookalike, kind, copies, marked: false };
      break;
    }
    // What the case marks stays set aside on its word (ADR-046): what a lookalike sent, and nothing
    // sent to one. Money sent to one is money.
    const marked = funds.dust === true || isMarked(from);
    if (marked) {
      const named = isMarked(from) ? from : isMarked(to) ? to : aside?.lookalike;
      const lookalike = named ?? from;
      const wallet = lookalike === from ? to : from;
      aside = {
        ...(aside?.lookalike === lookalike ? aside : { move, wallet, lookalike }),
        kind: funds.amount.units === 0n ? "nothing" : (aside?.kind ?? "dust"),
        marked: true,
      };
    }
    if (aside) setAside.set(edge, aside);
  }
  return { setAside };
}

/** The chains something was set aside on. */
export const chainsOf = ({ setAside }: Lookalikes): Set<Chain> =>
  new Set([...setAside.values()].map(({ move }) => move.chain));

const NAMED = 3;
const addresses = (n: number, which: string) =>
  `${count(n)} ${which} address${n === 1 ? "" : "es"}`;

/** One finding for each wallet that had transfers set aside: how many, from which addresses, and why. */
export function sayLookalikes(out: Findings, { setAside }: Lookalikes) {
  const byWallet = new Map<string, SetAside[]>();
  for (const aside of setAside.values()) {
    const list = byWallet.get(aside.wallet);
    if (list) list.push(aside);
    else byWallet.set(aside.wallet, [aside]);
  }
  for (const [wallet, list] of byWallet) {
    const subject = out.wallets.get(wallet) as Wallet;
    // One transfer that two files record is one.
    const once = new Map(list.map((aside) => [aside.move.transfer, aside]));
    const asides = [...once.values()].sort((a, b) => inOrder(a.move, b.move));
    const byCopy = new Map<string, SetAside[]>();
    for (const aside of asides) {
      const same = byCopy.get(aside.lookalike);
      if (same) same.push(aside);
      else byCopy.set(aside.lookalike, [aside]);
    }
    const me = out.name(wallet);
    const notes: Record<string, string> = {};
    const cited: Move[] = [];
    const reasons: string[] = [];
    const warnings: string[] = [];
    for (const [lookalike, same] of byCopy) {
      const copy = out.wallets.get(lookalike) as Wallet;
      const { copies, move } = same.find((each) => each.copies) ?? (same[0] as SetAside);
      const them = `${plural(same.length, "transfer")} between it and ${me}`;
      const reason = copies
        ? `${copy.address} matches the first ${count(copies.start)} and last ${count(copies.end)} characters of ${copies.address}, which ${copies.real.from === wallet ? `${me} sent` : `sent ${me}`} ${figure(copies.real.value)} ${copies.real.symbol} at ${clock(copies.real.ms)} UTC, ${lag(copies.real, move)} before the first of ${them}.`
        : `The case calls ${copy.address} a lookalike, with ${them}. Nothing in the case shows which address it copies.`;
      reasons.push(reason);
      notes[lookalike] = `Set aside: ${reason}`;
      cited.push(...same.map((aside) => aside.move), ...(copies ? [copies.real] : []));
      const kept = subject.out.filter((each) => each.to === lookalike);
      if (kept.length > 0)
        warnings.push(
          `${me} also sent ${figure(sum(kept.filter(({ asset }) => asset === first(kept).asset)))} ${first(kept).symbol} to ${copy.address} in ${plural(kept.length, "transfer")}, first at ${clock(first(kept).ms)} UTC. That is counted as money.`,
        );
    }
    const large = asides.filter(
      ({ marked, copies, kind, move }) =>
        marked && !copies && kind === "dust" && !isListedSpeck(move, out.config),
    );
    if (large.length > 0)
      warnings.push(
        `${plural(large.length, "transfer")} the case marks as dust ${large.length === 1 ? "is" : "are"} larger than dust: ${listed(large.slice(0, NAMED).map(({ move }) => `${figure(move.value)} ${move.symbol} in ${move.tx}`))}.`,
      );
    const moves = asides.map(({ move }) => move);
    const of = (kind: SetAside["kind"]) => asides.filter((aside) => aside.kind === kind).length;
    const kinds = [
      ...(of("dust") > 0 ? [`${count(of("dust"))} of dust`] : []),
      ...(of("nothing") > 0 ? [`${count(of("nothing"))} of nothing`] : []),
      ...(of("token") > 0
        ? [`${count(of("token"))} of another token in the figure of a real payment`]
        : []),
    ];
    const more = byCopy.size - NAMED;
    const [from, until] = [first(moves).ms, last(moves).ms];
    out.add(
      "lookalike-transfers",
      "set-aside",
      [subject, ...[...byCopy.keys()].map((id) => out.wallets.get(id) as Wallet)],
      cited,
      [from, until],
      `${plural(moves.length, "transfer")} between ${me} and ${addresses(byCopy.size, "lookalike")} ${moves.length === 1 ? "is" : "are"} set aside, so no other rule counts ${moves.length === 1 ? "it" : "them"}: ${listed(kinds)}, ${between(from, until)}. ${reasons.slice(0, NAMED).join(" ")}${more > 0 ? ` ${addresses(more, "more")} did the same, each with its reason on its own page.` : ""}`,
      totalsOf(out, wallet, moves),
      {
        lookalikes: byCopy.size,
        dust: of("dust"),
        nothing: of("nothing"),
        tokens: of("token"),
        markedByCase: asides.filter(({ marked }) => marked).length,
        foundByRule: asides.filter(({ copies }) => copies).length,
      },
      warnings,
      notes,
    );
  }
}

const isListedSpeck = (move: Move, { dustAtMost }: PatternConfig) => {
  const ceiling = dustAtMost[priced(move.chain, move.asset) ?? ""];
  return ceiling === undefined || move.value <= coin(ceiling);
};

/** What was set aside of each asset. Nothing at all has no total. */
function totalsOf(out: Findings, wallet: string, moves: readonly Move[]): PatternTotal[] {
  const assets = [...new Set(moves.filter(({ value }) => value > 0n).map(({ asset }) => asset))];
  return assets.sort(byText).map((asset) =>
    out.total(
      "set aside",
      wallet,
      moves.filter((move) => move.asset === asset && move.value > 0n),
    ),
  );
}
