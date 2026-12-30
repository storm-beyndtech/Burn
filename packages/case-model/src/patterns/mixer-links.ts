import { CHAIN_NAME } from "../schema/chain";
import {
  between,
  byText,
  COIN,
  clock,
  coin,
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
import { denominationsOf, mixerAt } from "./registry";

/**
 * Wallets that touch both sides of a mixer (ADR-051). A mixer hides which deposit paid for which
 * withdrawal, and nothing here undoes that. What stays in the open is the wallet it paid out to: it
 * may also have paid in, or have been paid directly by a wallet that did, or by one that paid the
 * wallets that did.
 *
 * It says what moved. A withdrawal can be sent to anyone's wallet without asking them, so even the
 * strongest of these is a link to look at and not a name.
 */
export function sayMixerLinks(out: Findings) {
  const coinOf = (wallet: Wallet) => COIN[wallet.chain];
  const speck = (move: Move) => isSpeck(out, move);
  const walletOf = (id: string) => out.wallets.get(id) as Wallet;

  /** By mixer and chain: who paid in and who was paid out, with the transfers. */
  const mixers = new Map<string, Sides>();
  for (const pool of out.wallets.values()) {
    const at = mixerAt(pool.chain, pool.address);
    if (!at || !out.config.linkChains.includes(pool.chain)) continue;
    const key = `${at.chain}|${at.mixer}`;
    const sides = mixers.get(key) ?? { mixer: at.mixer, paidIn: new Map(), paidOut: new Map() };
    mixers.set(key, sides);
    const asset = coinOf(pool);
    const sizes = (at.denomination ? [at.denomination] : denominationsOf(at.chain, at.mixer)).map(
      coin,
    );
    for (const move of pool.in) {
      if (move.asset !== asset || move.event === "aggregated_drain" || speck(move)) continue;
      if (walletOf(move.from).service) continue;
      if (sizes.length === 0 || sizes.includes(move.value)) push(sides.paidIn, move.from, move);
    }
    // Only a pool pays out. Beside the withdrawal, the same transaction can pay whoever sent it a fee.
    if (at.role !== "pool") continue;
    const largest = new Map<string, Move>();
    for (const move of pool.out) {
      if (move.asset !== asset || speck(move)) continue;
      const known = largest.get(move.tx);
      if (!known || move.value > known.value) largest.set(move.tx, move);
    }
    const [size] = sizes;
    for (const move of largest.values()) {
      if (walletOf(move.to).service) continue;
      // A fixed-size pool pays out its size less a fee: much less is the fee itself.
      if (size !== undefined && (move.value > size || move.value * 2n <= size)) continue;
      push(sides.paidOut, move.to, move);
    }
  }

  for (const { paidIn, paidOut } of mixers.values())
    for (const moves of [...paidIn.values(), ...paidOut.values()]) moves.sort(inOrder);
  for (const [, { mixer, paidIn, paidOut }] of [...mixers].sort(([a], [b]) => byText(a, b)))
    for (const [id, withdrawals] of paidOut) {
      const wallet = walletOf(id);
      const where = `${mixer} on ${CHAIN_NAME[wallet.chain]}`;
      const symbol = first(withdrawals).symbol;
      const took = `${out.name(id)} was paid ${figure(sum(withdrawals))} ${symbol} out of ${where} in ${plural(withdrawals.length, "withdrawal")} ${between(first(withdrawals).ms, last(withdrawals).ms)}`;
      const unasked =
        "Anyone can have a mixer pay any wallet, and this doesn't show which deposit paid for a withdrawal.";
      const say = (
        variant: string,
        subjects: readonly Wallet[],
        links: readonly Move[],
        words: string,
        totals: Parameters<Findings["add"]>[6],
        metrics: Parameters<Findings["add"]>[7],
        gaps: readonly string[] = [],
      ) => {
        const moves = [...withdrawals, ...links].sort(inOrder);
        out.add(
          "mixer-both-sides",
          `${mixer}:${variant}`,
          subjects,
          moves,
          [first(moves).ms, last(moves).ms],
          `${took}${words}`,
          [out.total("withdrawn", id, withdrawals), ...totals],
          { variant, mixer, withdrawals: withdrawals.length, ...metrics },
          [unasked, ...gaps],
        );
      };

      // It paid in itself.
      const own = paidIn.get(id) ?? [];
      if (own.length > 0) {
        const before = withdrawals.filter((move) => inOrder(move, first(own)) < 0).length;
        say(
          "same wallet",
          [wallet],
          own,
          `, and paid ${figure(sum(own))} ${symbol} into it in ${plural(own.length, "deposit")} ${between(first(own).ms, last(own).ms)}.${before === withdrawals.length ? ` ${withdrawals.length === 1 ? "The withdrawal" : "Every withdrawal"} came before its first deposit, so those deposits didn't pay for ${withdrawals.length === 1 ? "it" : "them"}.` : ""}`,
          [out.total("deposited", id, own)],
          { deposits: own.length, withdrawalsBeforeDeposits: before },
        );
      }

      // Someone on the other side paid it directly.
      const payments = new Map<string, Move[]>();
      for (const move of wallet.in)
        if (
          !speck(move) &&
          !move.bridge &&
          move.event !== "bridge_arrival" &&
          move.event !== "aggregated_drain"
        )
          push(payments, move.from, move);
      for (const [payer, paid] of [...payments].sort(([a], [b]) => byText(a, b))) {
        const other = walletOf(payer);
        if (other.service || other.lookalike) continue;
        const asset = first(paid).asset;
        const direct = paid.filter((move) => move.asset === asset);
        const words = `${out.name(payer)} paid it ${figure(sum(direct))} ${first(direct).symbol} directly in ${plural(direct.length, "transfer")}, first at ${clock(first(direct).ms)} UTC`;
        const deposits = paidIn.get(payer) ?? [];
        if (deposits.length > 0) {
          if (!isPersonal(out, other)) continue;
          say(
            "paid by a depositor",
            [wallet, other],
            [...direct, ...deposits],
            `. ${words}, and itself paid ${figure(sum(deposits))} ${symbol} into ${mixer} in ${plural(deposits.length, "deposit")} ${between(first(deposits).ms, last(deposits).ms)}.`,
            [out.total("sent", payer, direct), out.total("deposited", payer, deposits)],
            { payments: direct.length, deposits: deposits.length },
          );
          continue;
        }
        // It paid wallets that then paid in. Many services do that too, so this one has to show
        // where its money came from.
        const funded = new Map<string, Move[]>();
        for (const move of other.out) {
          const into = move.to === id ? undefined : paidIn.get(move.to);
          if (into && move.asset === coinOf(other) && !speck(move) && !move.bridge)
            if (inOrder(move, first(into)) < 0) push(funded, move.to, move);
        }
        const relays = [...funded].map(([depositor, funding]) => ({
          funding,
          into: paidIn.get(depositor) as Move[],
        }));
        if (relays.length === 0 || !isAccounted(out, other)) continue;
        const funding = relays.flatMap((relay) => relay.funding);
        const into = relays.flatMap((relay) => relay.into).sort(inOrder);
        say(
          "paid by a depositor's funder",
          [wallet, other],
          [...direct, ...funding, ...into],
          `. ${words}. It had also paid ${figure(sum(funding))} ${symbol} to ${plural(relays.length, "other wallet")} that later paid ${figure(sum(into))} ${symbol} into ${mixer} in ${plural(into.length, "deposit")}.`,
          [out.total("sent", payer, direct)],
          { payments: direct.length, depositors: relays.length, deposits: into.length },
          [
            `${out.name(payer)} didn't pay into the mixer itself, so this is a step weaker. It paid ${plural(
              parties(
                other.out.filter((move) => !speck(move)),
                "to",
              ),
              "wallet",
            )} in the case: if it is an exchange or a service that pays many people, this connects nothing.`,
          ],
        );
      }
    }
}

interface Sides {
  mixer: string;
  paidIn: Map<string, Move[]>;
  paidOut: Map<string, Move[]>;
}

function push(map: Map<string, Move[]>, key: string, move: Move) {
  const list = map.get(key);
  if (list) list.push(move);
  else map.set(key, [move]);
}

const isSpeck = ({ config }: Findings, { symbol, value }: Move) => {
  const ceiling = config.dustAtMost[symbol];
  return ceiling !== undefined && value <= coin(ceiling);
};

const parties = (moves: readonly Move[], end: "from" | "to") =>
  new Set(moves.map((move) => move[end])).size;

/**
 * Whether the case shows where a wallet's money came from: a few senders cover nearly all it paid
 * out. An exchange or a payment service pays many people from money nobody in the case sent it, and
 * a wallet it paid is no closer to the others for that (ADR-050, decision 4).
 */
function isAccounted(out: Findings, wallet: Wallet): boolean {
  const asset = COIN[wallet.chain];
  const from = new Map<string, bigint>();
  for (const move of wallet.in)
    if (move.asset === asset) from.set(move.from, (from.get(move.from) ?? 0n) + move.value);
  const largest = [...from.values()]
    .sort((a, b) => (a > b ? -1 : a < b ? 1 : 0))
    .slice(0, out.config.maxSharedCounterparties)
    .reduce((total, value) => total + value, 0n);
  const went = sum(wallet.out.filter((move) => move.asset === asset));
  return largest > 0n && largest * 100n >= went * BigInt(out.config.accountedPercent);
}

/** Whether a wallet has few enough others around it to be no service, or accounts for its money. */
const isPersonal = (out: Findings, wallet: Wallet) => {
  const [came, went] = [wallet.in, wallet.out].map((moves) =>
    moves.filter((move) => !isSpeck(out, move)),
  ) as [Move[], Move[]];
  return (
    Math.max(parties(came, "from"), parties(went, "to")) <= out.config.maxSharedCounterparties ||
    isAccounted(out, wallet)
  );
};
