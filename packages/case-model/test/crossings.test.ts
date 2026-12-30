import { describe, expect, it } from "vitest";
import { buildIndex, detectPatterns, FLOW_TABLE, type GraphEdgeOf, nodeId } from "../src";
import { readMemo } from "../src/patterns/crossings";
import {
  address,
  at,
  type Event,
  expectAnyOrder,
  expectPlainWords,
  filesOf,
  find,
  hash,
  id,
  indexOf,
  only,
  send,
} from "./flows";

const RULE = "bridge-crossing";
const A = address("a1", "a1");
const B = address("b2", "b2");
const VAULT = address("ee", "ee");
const FAR_VAULT = address("ff", "ff");
/** A made-up Bitcoin address: the right letters, no real key. */
const BTC = "bc1qmadeupmadeupmadeupmadeupmadeupmadeup0";
const THOR = "THORChain";
const bare = (tx: string) => tx.slice(2).toUpperCase();
const deposit = (
  seconds: number,
  amount: string,
  memo: string | undefined,
  more: Partial<Event> = {},
) =>
  send(seconds, A, VAULT, amount, {
    bridge: { service: THOR, side: "in", ...(memo && { memo }) },
    ...more,
  });
const payout = (seconds: number, amount: string, memo: string, more: Partial<Event> = {}) =>
  send(seconds, FAR_VAULT, B, amount, {
    chain: "base",
    bridge: { service: THOR, side: "out", memo },
    ...more,
  });

describe("a memo", () => {
  it("names what a swap asks for, and where", () => {
    expect(readMemo(`=:b:${BTC}:1000/0/1:aa:0`)).toEqual({
      says: "swap",
      asset: "BTC.BTC",
      to: BTC,
    });
    expect(readMemo(`SWAP:ETH.ETH:${A}/${B}:1`)).toEqual({
      says: "swap",
      asset: "ETH.ETH",
      to: A,
      refundTo: B,
    });
    expect(readMemo(`s:f:${A}`)).toMatchObject({ asset: "BASE.ETH" });
  });

  it("names the deposit a payout or a refund is for", () => {
    expect(readMemo(`OUT:${bare(hash(9))}`)).toEqual({ says: "payout", of: bare(hash(9)) });
    expect(readMemo("REFUND:ABC")).toEqual({ says: "refund", of: "ABC" });
  });

  it.each(["", "hello", "MIGRATE:123", "=:b", "=:b:/x", "OUT:", "+:BTC.BTC:x"])(
    "says nothing in %j",
    (memo) => {
      expect(readMemo(memo)).toBeUndefined();
    },
  );
});

describe("a crossing the service's record joins", () => {
  const paid = deposit(0, "50", `=:f:${B}:0/1/0`);
  const came = payout(600, "49.7", `OUT:${bare(paid.tx)}`);

  it("matches a payout whose memo carries the deposit's hash, across chains", () => {
    const finding = only(find(RULE, [paid, came]));
    expect(finding).toMatchObject({
      chain: "ethereum",
      subjects: [id(A), id(B, "base")],
      txs: [paid.tx, came.tx],
      txNodes: [nodeId.tx("ethereum", paid.tx), nodeId.tx("base", came.tx)],
      start: at(0),
      end: at(600),
      metrics: {
        variant: "matched",
        matchedBy: "deposit hash",
        deposits: 1,
        payouts: 1,
        toChain: "Base",
      },
      totals: [
        { of: "deposited", chain: "ethereum", units: 50n * 10n ** 18n },
        { of: "received", chain: "base", units: 497n * 10n ** 17n },
      ],
      gaps: [],
    });
    expect(finding.statement).toContain("The payout's memo carries the deposit's hash.");
    expect(finding.notes?.[nodeId.tx("base", came.tx)]).toContain(paid.tx);
    expectPlainWords([finding]);
  });

  it("matches one id on both sides, as a burn and its mint have", () => {
    const by = (side: "in" | "out", mark: string) =>
      ({ bridge: { service: "CCTP", side, id: mark } }) as const;
    const events = [
      send(0, A, VAULT, "1000", { asset: "USDC", ...by("in", "0:77") }),
      send(20, FAR_VAULT, B, "1000", { asset: "USDC", chain: "base", ...by("out", "0:77") }),
      send(25, FAR_VAULT, B, "1000", { asset: "USDC", chain: "base", ...by("out", "0:78") }),
    ];
    const [matched, loose, ...others] = find(RULE, events);
    expect(others).toEqual([]);
    expect(matched).toMatchObject({
      metrics: { matchedBy: "service id" },
      txs: [events[0]?.tx, events[1]?.tx],
    });
    // The same amount five seconds later has another id, so it is another payment.
    expect(loose).toMatchObject({
      metrics: { variant: "unmatched payout" },
      gaps: ["No deposit with its id 0:78 is in the case."],
    });
    expectPlainWords(find(RULE, events));
  });

  it("matches a payout on a chain a case can't hold, when its record is given", () => {
    const withFar = (seconds: number, amount: string, btc: string, n: number) => {
      const made = deposit(seconds, amount, `=:b:${BTC}:0/1/0`);
      made.bridge = {
        service: THOR,
        side: "in",
        memo: `=:b:${BTC}:0/1/0`,
        other: {
          chain: "Bitcoin",
          tx: `${n}`.repeat(64),
          address: BTC,
          asset: "BTC",
          amount: btc,
          time: at(seconds + 900),
          memo: `OUT:${bare(made.tx)}`,
        },
      };
      return made;
    };
    const events = [withFar(0, "80", "2.3", 1), withFar(60, "100", "2.9", 2)];
    const finding = only(find(RULE, events));
    expect(finding).toMatchObject({
      subjects: [id(A)],
      end: at(960),
      metrics: { deposits: 2, payouts: 2, toChain: "Bitcoin", paidOut: "5.2 BTC" },
      gaps: [
        "The payout side is on Bitcoin and is as the case's record states it: it is no transfer in the case.",
      ],
    });
    expect(finding.statement).toContain(`5.2 BTC came out to ${BTC} on Bitcoin in 2 transfers`);
    expectPlainWords([finding]);
  });

  it("reads a refund as money that came back", () => {
    const back = send(300, VAULT, A, "49.9", {
      bridge: { service: THOR, side: "out", memo: `REFUND:${bare(paid.tx)}` },
    });
    const finding = only(find(RULE, [paid, back]));
    expect(finding.metrics.variant).toBe("refund");
    expect(finding.statement).toContain("came back to");
    expectPlainWords([finding]);
  });

  it("joins several payouts to one deposit when each names it", () => {
    const second = payout(700, "0.2", `OUT:${bare(paid.tx)}`);
    expect(only(find(RULE, [paid, came, second])).metrics).toMatchObject({
      deposits: 1,
      payouts: 2,
    });
  });

  it("is the same however the transfers are ordered", () => {
    expectAnyOrder(RULE, [
      paid,
      came,
      deposit(30, "7", `=:f:${B}`),
      payout(640, "6.9", "OUT:00"),
      send(9, A, B, "1"),
    ]);
  });
});

describe("a crossing no record joins", () => {
  it("is never joined by time and amount, and says it is unmatched", () => {
    const events = [deposit(0, "50", `=:b:${BTC}`), payout(60, "50", `OUT:${bare(hash(9_999))}`)];
    const found = find(RULE, events);
    expect(found.map(({ metrics }) => metrics.variant)).toEqual([
      "unmatched deposit",
      "unmatched payout",
    ]);
    expect(found[0]).toMatchObject({
      metrics: { asksFor: "BTC.BTC", payoutAddress: BTC },
      gaps: ["No payout that carries its hash is in the case."],
    });
    expect(found[0]?.statement).toContain(`asking for BTC.BTC at ${BTC} on Bitcoin.`);
    expect(found[1]?.gaps[0]).toContain("which the case doesn't hold");
    expectPlainWords(found);
  });

  it("says so of an arrival with no record at all", () => {
    const events = [100, 160].map((seconds) =>
      send(seconds, VAULT, A, "70", { kind: "bridge_arrival" }),
    );
    const finding = only(find(RULE, events));
    expect(finding.metrics).toMatchObject({ variant: "unmatched payout", transfers: 2 });
    expect(finding.statement).toContain("holds no record from the bridge");
    expectPlainWords([finding]);
  });

  it("doesn't pair an id that several transfers carry", () => {
    const channel = (side: "in" | "out") =>
      ({ bridge: { service: "Chainflip", side, id: "12-3" } }) as const;
    const found = find(RULE, [
      send(0, A, VAULT, "5", channel("in")),
      send(10, A, VAULT, "6", channel("in")),
      send(90, FAR_VAULT, B, "5", { chain: "base", ...channel("out") }),
    ]);
    expect(found.map(({ metrics }) => metrics.variant)).toEqual([
      "unmatched deposit",
      "unmatched payout",
    ]);
    for (const { gaps } of found) expect(gaps[0]).toContain("doesn't say which go together");
  });

  it("doesn't join records that contradict each other, and says how on both sides", () => {
    const paid = deposit(0, "50", `=:f:${B}`);
    const elsewhere = payout(60, "49", `OUT:${bare(paid.tx)}`, { to: address("c3", "c3") });
    const found = find(RULE, [paid, elsewhere]);
    expect(found.map(({ metrics }) => metrics.variant)).toEqual([
      "unmatched deposit",
      "unmatched payout",
    ]);
    for (const { gaps } of found) expect(gaps[0]).toContain(`asks to be paid out to ${B}`);
    const early = payout(-301, "49", `OUT:${bare(paid.tx)}`);
    expect(find(RULE, [early, paid]).map(({ gaps }) => gaps[0])).toEqual([
      expect.stringContaining("the deposit came 301 seconds after the payout"),
      expect.stringContaining("the deposit came 301 seconds after the payout"),
    ]);
    // Two chains' clocks can be a little apart.
    expect(
      only(find(RULE, [payout(-300, "49", `OUT:${bare(paid.tx)}`), paid])).metrics.variant,
    ).toBe("matched");
    expectPlainWords(found);
  });

  it("doesn't join a record of another service, or a memo written on the wrong side", () => {
    const paid = deposit(0, "50", `=:f:${B}`);
    const other = payout(60, "49", `OUT:${bare(paid.tx)}`);
    other.bridge = { service: "Maya", side: "out", memo: `OUT:${bare(paid.tx)}` };
    expect(find(RULE, [paid, other]).map(({ metrics }) => metrics.service)).toEqual([THOR, "Maya"]);
    const wrong = deposit(0, "50", `OUT:${bare(hash(1))}`);
    expect(only(find(RULE, [wrong])).gaps[0]).toContain("contradicts itself");
  });

  it("doesn't choose between two deposits in one transaction", () => {
    const paid = [
      deposit(0, "50", `=:f:${B}`, { tx: hash(7_777) }),
      deposit(0, "20", `=:f:${B}`, { tx: hash(7_777) }),
    ];
    const found = find(RULE, [...paid, payout(60, "49", `OUT:${bare(hash(7_777))}`)]);
    expect(found.map(({ metrics }) => metrics.variant)).not.toContain("matched");
  });
});

describe("what a bridge doesn't show", () => {
  it("connects no two wallets that used the same one", () => {
    const ROUTER = "0xd90e2f925da726b50c4ed8d0fb90ad053324f31b";
    const paidBy = (bridge?: Event["bridge"]) =>
      find("overlapping-deposits", [
        send(-500, VAULT, A, "30", bridge && { bridge }),
        send(-400, VAULT, B, "30", bridge && { bridge }),
        ...[0, 40].flatMap((seconds) => [
          send(seconds, A, ROUTER, "10"),
          send(seconds + 13, B, ROUTER, "10"),
        ]),
      ]);
    expect(paidBy()).toHaveLength(1);
    expect(paidBy({ service: THOR, side: "out", memo: "OUT:00" })).toEqual([]);
  });
});

describe("a bridge's record in the case files", () => {
  const paid = deposit(0, "50", `=:b:${BTC}`);
  paid.bridge = {
    service: 'A "quoted", service',
    side: "in",
    id: "9",
    memo: `=:b:${BTC}`,
    other: { chain: "Bitcoin", tx: "ab".repeat(32), address: BTC, amount: "1.5" },
  };

  it("goes from the flow file through the table to the transfer, unchanged", () => {
    const index = indexOf([paid]);
    const [edge] = index.edgesByKind.get("funds") ?? [];
    expect((index.graph.getEdgeAttributes(edge as string) as GraphEdgeOf<"funds">).bridge).toEqual(
      paid.bridge,
    );
  });

  it("adds no column to a case that has none", () => {
    const table = filesOf([send(0, A, B, "1")]).find(({ path }) => path === FLOW_TABLE)?.content;
    expect(table).not.toMatch(/bridge|other_/);
  });

  it("is read on Solana too, and one it can't read is reported while the money stays", () => {
    const [wallet, vault] = [
      "4AV2Qzp3N4c9RfzyEbNZs2wqWfW4EwKnnxFAZCndvfGh",
      "9fhQBbumKEFuXtMBDw8AaQyAjCorLGJQiS3skWZdQyQD",
    ];
    const signature = "1".repeat(64);
    const table = (side: string) =>
      buildIndex([
        {
          path: "transfers/s.csv",
          content: `source,target,lamports,signature,block_time,bridge_service,bridge_side,bridge_memo\n${vault},${wallet},5000000000,${signature},${at(0)},THORChain,${side},=:e:${A}\n`,
        },
      ]);
    expect(table("in").problems).toEqual([]);
    expect(only(detectPatterns(table("in"))).metrics).toMatchObject({
      variant: "unmatched deposit",
      asksFor: "ETH.ETH",
    });
    const bad = table("sideways");
    expect(bad.problems[0]?.message).toContain("bridge record not read: side");
    expect(bad.edgesByKind.get("funds")?.size).toBe(1);
  });
});
