import { describe, expect, it } from "vitest";
import { buildIndex, detectPatterns, MIXER_ADDRESSES } from "../src";
import {
  address,
  at,
  type Event,
  expectAnyOrder,
  expectPlainWords,
  find,
  id,
  only,
  send,
} from "./flows";

const RULE = "mixer-both-sides";
const ROUTER = "0xd90e2f925da726b50c4ed8d0fb90ad053324f31b";
const POOL = MIXER_ADDRESSES.find(({ denomination }) => denomination === "10")?.address as string;
const [OUT, PAYER, RELAY, SOURCE, OTHER, FEE] = ["a1", "b2", "c3", "d4", "e5", "f6"].map((byte) =>
  address(byte, byte),
) as [string, string, string, string, string, string];
/** A withdrawal of one 10 ETH deposit, less the fee whoever sent it was paid. */
const withdraw = (seconds: number, to: string, tx?: string): Event[] => {
  const paid = send(seconds, POOL, to, "9.97", tx ? { tx } : {});
  return [paid, send(seconds, POOL, FEE, "0.03", { tx: paid.tx })];
};

describe("the same wallet on both sides of a mixer", () => {
  const events = [
    ...withdraw(0, OUT),
    send(3_600, OUT, ROUTER, "10"),
    send(3_660, OUT, ROUTER, "1"),
  ];

  it("finds one that was paid out to and paid in", () => {
    const finding = only(find(RULE, events));
    expect(finding).toMatchObject({
      tier: "derived",
      subjects: [id(OUT)],
      start: at(0),
      end: at(3_660),
      metrics: {
        variant: "same wallet",
        withdrawals: 1,
        deposits: 2,
        withdrawalsBeforeDeposits: 1,
      },
      totals: [
        { of: "withdrawn", units: 997n * 10n ** 16n },
        { of: "deposited", units: 11n * 10n ** 18n },
      ],
    });
    expect(finding.txs).toEqual([events[0], events[2], events[3]].map((event) => event?.tx));
    expect(finding.statement).toContain("The withdrawal came before its first deposit");
    expect(finding.gaps[0]).toContain("Anyone can have a mixer pay any wallet");
    expectPlainWords([finding]);
  });

  it("doesn't say the deposits couldn't have paid when one came first", () => {
    const finding = only(find(RULE, [send(-60, OUT, ROUTER, "10"), ...withdraw(0, OUT)]));
    expect(finding.metrics.withdrawalsBeforeDeposits).toBe(0);
    expect(finding.statement).not.toContain("came before");
  });

  it("is the same however the transfers are ordered", () => expectAnyOrder(RULE, events));

  it("doesn't take the fee beside a withdrawal for one, with or without the withdrawal", () => {
    const fees = [...withdraw(0, OTHER), send(90, FEE, ROUTER, "1")];
    expect(find(RULE, fees)).toEqual([]);
    expect(find(RULE, fees.slice(1))).toEqual([]);
  });

  it("doesn't take the router, a speck or another chain's copy of a pool for a withdrawal", () => {
    expect(find(RULE, [send(0, ROUTER, OUT, "10"), send(60, OUT, ROUTER, "10")])).toEqual([]);
    expect(find(RULE, [send(0, POOL, OUT, "0.0001"), send(60, OUT, ROUTER, "10")])).toEqual([]);
    const onBase = { chain: "base" } as const;
    expect(
      find(RULE, [send(0, POOL, OUT, "9.9", onBase), send(60, OUT, POOL, "10", onBase)]),
    ).toEqual([]);
  });

  it("needs a deposit in a size the mixer takes", () => {
    expect(find(RULE, [...withdraw(0, OUT), send(60, OUT, ROUTER, "7.5")])).toEqual([]);
  });
});

describe("a wallet paid out to, and paid directly by one that paid in", () => {
  const events = [
    send(-900, PAYER, ROUTER, "10"),
    send(-800, PAYER, ROUTER, "10"),
    ...withdraw(0, OUT),
    send(600, PAYER, OUT, "3.5"),
  ];

  it("names both wallets and cites the payment, the deposits and the withdrawal", () => {
    const finding = only(find(RULE, events));
    expect(finding).toMatchObject({
      subjects: [id(OUT), id(PAYER)],
      metrics: { variant: "paid by a depositor", payments: 1, deposits: 2 },
    });
    expect(finding.txs).toHaveLength(4);
    expectPlainWords([finding]);
  });

  it("is nothing without the payment: sharing a mixer is no link", () => {
    expect(find(RULE, events.slice(0, 4))).toEqual([]);
    expect(find(RULE, [...events.slice(0, 4), send(600, PAYER, OUT, "0.0001")])).toEqual([]);
  });

  it("stops at a service, by its part or by how many it pays", () => {
    expect(find(RULE, events, [{ address: PAYER, role: "coinbase_labelled" }])).toEqual([]);
    const crowd = Array.from({ length: 10 }, (_, turn) =>
      send(1_000 + turn, PAYER, address((turn + 16).toString(16), "9"), "1"),
    );
    expect(find(RULE, [...events, ...crowd.slice(0, 8)])).toHaveLength(1);
    expect(find(RULE, [...events, ...crowd])).toEqual([]);
    // Unless the case shows where all it paid out came from.
    expect(find(RULE, [...events, ...crowd, send(-2_000, SOURCE, PAYER, "33.5")])).toHaveLength(1);
  });

  it("doesn't count what a bridge paid", () => {
    const bridged = send(600, PAYER, OUT, "3.5", {
      bridge: { service: "X", side: "out", id: "1" },
    });
    expect(find(RULE, [...events.slice(0, 4), bridged])).toEqual([]);
  });
});

describe("a wallet paid out to, and paid directly by one that funded depositors", () => {
  const events = [
    send(-5_000, SOURCE, PAYER, "60"),
    send(-4_000, PAYER, RELAY, "20"),
    send(-3_900, RELAY, ROUTER, "10"),
    send(-3_800, RELAY, ROUTER, "10"),
    ...withdraw(0, OUT),
    send(600, PAYER, OUT, "35"),
  ];

  it("finds it, and says it is a step weaker", () => {
    const finding = only(find(RULE, events));
    expect(finding).toMatchObject({
      subjects: [id(OUT), id(PAYER)],
      metrics: { variant: "paid by a depositor's funder", payments: 1, depositors: 1, deposits: 2 },
    });
    expect(finding.gaps[1]).toContain("a step weaker");
    expect(finding.gaps[1]).toContain("It paid 2 wallets in the case");
    expectPlainWords([finding]);
  });

  it("is nothing when the case doesn't show where the payer's money came from", () => {
    // An exchange paid both: nobody in the case paid the exchange.
    expect(find(RULE, events.slice(1))).toEqual([]);
    expect(find(RULE, [send(-5_000, SOURCE, PAYER, "40"), ...events.slice(1)])).toEqual([]);
  });

  it("needs the funding to come before the deposits", () => {
    const late = events.map((event, turn) =>
      turn === 1 ? { ...event, timestamp_utc: at(-3_000) } : event,
    );
    expect(find(RULE, late)).toEqual([]);
  });
});

describe("Privacy Cash on Solana", () => {
  const POOL_ACCOUNT = MIXER_ADDRESSES.find(({ mixer }) => mixer === "Privacy Cash")
    ?.address as string;
  // Made-up keys: 32 bytes in base58.
  const [WALLET, FRIEND] = ["7", "8"].map((digit) => `${digit}`.repeat(43)) as [string, string];
  const row = (n: string, seconds: number, from: string, to: string, sol: number) =>
    [from, to, sol * 1e9, n.repeat(87), at(seconds)].join(",");
  const read = (...rows: string[]) => {
    const index = buildIndex([
      {
        path: "transfers/s.csv",
        content: `source,target,lamports,signature,block_time\n${rows.join("\n")}\n`,
      },
    ]);
    expect(index.problems).toEqual([]);
    return detectPatterns(index);
  };

  it("takes any amount, and finds both sides", () => {
    const paid = row("5", 0, POOL_ACCOUNT, WALLET, 84.4);
    expect(only(read(paid, row("6", 60, WALLET, POOL_ACCOUNT, 41.9))).metrics.variant).toBe(
      "same wallet",
    );
    const friend = [row("6", -60, FRIEND, POOL_ACCOUNT, 12), row("7", 90, FRIEND, WALLET, 30)];
    expect(only(read(paid, ...friend)).metrics.variant).toBe("paid by a depositor");
    expect(read(paid)).toEqual([]);
  });
});
