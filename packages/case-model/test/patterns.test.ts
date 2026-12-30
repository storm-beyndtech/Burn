import { describe, expect, it } from "vitest";
import {
  addressFits,
  buildIndex,
  type CaseFile,
  type CaseIndex,
  chainKey,
  createIncrementalIndex,
  createQueryApi,
  DEFAULT_PATTERN_CONFIG,
  denominationsOf,
  detectPatterns,
  FLOW_TABLE,
  type FlowCase,
  type GraphEdgeOf,
  importFlowCase,
  KNOWN_TOKENS,
  MIXER_ADDRESSES,
  mixerAt,
  nodeId,
  PATTERN_RULES,
  type PatternFinding,
  type PatternRuleId,
  patternsOf,
  restoreIndex,
  snapshotIndex,
  WRAPPED_COINS,
} from "../src";

// Synthetic transfers (ADR-050). Every wallet, transaction, time and amount is made up; only the
// mixer's and the wrapped coin's own contracts are real addresses, because the rules know them.
type Event = FlowCase["events"][number];
type Node = FlowCase["nodes"][number];
type Chain = Event["chain"];

const wallet = (byte: string) => `0x${byte.repeat(20)}`;
const [A, B, C, D, E] = ["a1", "b2", "c3", "d4", "e5"].map(wallet) as [
  string,
  string,
  string,
  string,
  string,
];
const ROUTER = "0xd90e2f925da726b50c4ed8d0fb90ad053324f31b";
const WETH = "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2";
const NOON = Date.parse("2026-11-02T12:00:00Z");
const at = (seconds: number) => new Date(NOON + seconds * 1000).toISOString().replace(".000Z", "Z");
const wei = (amount: string) => {
  const [whole = "0", part = ""] = amount.split(".");
  return `${BigInt(whole + part.padEnd(18, "0"))}`;
};

let made = 0;
/** One transfer of ETH on Ethereum, `seconds` after noon, unless `more` says something else. */
function send(
  seconds: number,
  from: string,
  to: string,
  amount: string,
  more: Partial<Event> = {},
): Event {
  made += 1;
  return {
    id: `E${made}`,
    chain: "ethereum",
    timestamp_utc: at(seconds),
    tx: `0x${made.toString(16).padStart(64, "0")}`,
    from,
    to,
    asset: "ETH",
    amount,
    amount_units: wei(amount),
    ...more,
  };
}
/** Deposits through the router, `step` seconds apart. */
const deposits = (start: number, step: number, from: string, sizes: readonly string[]) =>
  sizes.map((size, turn) => send(start + turn * step, from, ROUTER, size));

/** The files of a case with these transfers. A node is a counterparty unless it is given. */
function filesOf(events: readonly Event[], nodes: readonly Partial<Node>[] = []): CaseFile[] {
  const chains = new Map<string, Set<Chain>>();
  for (const { from, to, chain } of events)
    for (const end of [from, to]) chains.set(end, (chains.get(end) ?? new Set()).add(chain));
  return importFlowCase({
    case: { id: "synthetic", title: "Synthetic" },
    nodes: [...chains].map(([address, on]) => ({
      address,
      role: "counterparty",
      label: null,
      chains: [...on],
      ...nodes.find((node) => node.address === address),
    })),
    events: [...events],
    timeline: [],
  });
}
const indexOf = (events: readonly Event[], nodes?: readonly Partial<Node>[]): CaseIndex => {
  const index = buildIndex(filesOf(events, nodes));
  expect(index.problems).toEqual([]);
  return index;
};
const find = (events: readonly Event[], nodes?: readonly Partial<Node>[]) =>
  detectPatterns(indexOf(events, nodes));
const only = (findings: readonly PatternFinding[], rule: PatternRuleId) =>
  findings.filter((finding) => finding.rule === rule);
const one = (findings: readonly PatternFinding[], rule: PatternRuleId, variant?: string) => {
  const found = only(findings, rule).filter(
    ({ metrics }) => variant === undefined || metrics.variant === variant,
  );
  expect(found, rule).toHaveLength(1);
  return found[0] as PatternFinding;
};
const id = (address: string, chain: Chain = "ethereum") => nodeId.wallet(chain, address);
const ledger = (address: string): Partial<Node> => ({
  address,
  complete_ledgers: [{ chain: "ethereum", asset: "ETH" }],
});

describe("the mixer list", () => {
  it("knows each address on its own chain only", () => {
    expect(mixerAt("ethereum", ROUTER)).toMatchObject({ mixer: "Tornado Cash", role: "router" });
    expect(mixerAt("base", ROUTER)).toBeUndefined();
    expect(denominationsOf("ethereum", "Tornado Cash")).toEqual(["100", "10", "1", "0.1"]);
    for (const { chain, address } of [...MIXER_ADDRESSES, ...WRAPPED_COINS, ...KNOWN_TOKENS])
      expect(addressFits(chain, address) && address === chainKey(address)).toBe(true);
  });
});

describe("1. repeated fixed-size transfers", () => {
  // Six of 100 ETH in 156 seconds, then what was left.
  const staged = [
    ...[0, 31, 62, 93, 125, 156].map((seconds) => send(seconds, A, B, "100")),
    send(200, A, B, "64.25"),
  ];

  it("finds six 100 ETH transfers to a wallet that is no mixer, and doesn't call it one", () => {
    const finding = one(find(staged), "fixed-size-transfers");
    expect(finding).toMatchObject({
      version: 1,
      tier: "derived",
      chain: "ethereum",
      subjects: [id(A)],
      start: at(0),
      end: at(156),
      metrics: { mixer: null, recipient: id(B), largestSize: "100", seconds: 156 },
      gaps: [],
    });
    expect(finding.txs).toEqual(staged.slice(0, 6).map(({ tx }) => tx));
    expect(finding.edges).toHaveLength(6);
    expect(finding.totals).toEqual([
      {
        of: "sent",
        wallet: id(A),
        chain: "ethereum",
        asset: "ETH",
        symbol: "ETH",
        units: 600n * 10n ** 18n,
        decimals: 18,
        transfers: 6,
      },
    ]);
    expect(finding.statement).toBe(
      "0xa1a1…a1a1 sent 6 transfers of 100 ETH to 0xb2b2…b2b2 on Ethereum between 2026-11-02 12:00:00 and 12:02:36 UTC, 600 ETH in total.",
    );
    expect(JSON.stringify(finding.statement + finding.gaps)).not.toMatch(/mixer|deposit|Tornado/i);
  });

  it("calls them deposits when the recipient is a mixer's, router and pool alike", () => {
    const pool = MIXER_ADDRESSES.find(({ denomination }) => denomination === "10")
      ?.address as string;
    const finding = one(
      find([
        send(0, A, ROUTER, "10"),
        send(40, A, pool, "10"),
        send(80, A, ROUTER, "10"),
        send(90, A, ROUTER, "1"),
      ]),
      "fixed-size-transfers",
    );
    expect(finding.metrics.mixer).toBe("Tornado Cash");
    expect(finding.totals).toMatchObject([{ of: "deposited", transfers: 3 }]);
    expect(finding.statement).toContain("made 3 deposits of 10 ETH to Tornado Cash");
  });

  it("splits a burst where more than 120 seconds pass, and needs three in one", () => {
    const steps = (gap: number) => [0, gap, 2 * gap].map((seconds) => send(seconds, A, B, "5"));
    expect(only(find(steps(120)), "fixed-size-transfers")).toHaveLength(1);
    expect(only(find(steps(121)), "fixed-size-transfers")).toEqual([]);
    const index = indexOf(steps(121));
    expect(only(detectPatterns(index, { burstGapSeconds: 200 }), "fixed-size-transfers")).toEqual([
      expect.objectContaining({ subjects: [id(A)] }),
    ]);
  });

  it("wants a round amount: a whole number, or a size a mixer takes", () => {
    const three = (amount: string) =>
      only(find([0, 10, 20].map((seconds) => send(seconds, A, B, amount))), "fixed-size-transfers");
    expect([three("7"), three("0.1")].map((found) => found.length)).toEqual([1, 1]);
    expect([three("7.25"), three("0.2")].flat()).toEqual([]);
  });

  it("reads one amount written at two precisions as one size, and says it is only a figure", () => {
    // The token's decimals are nowhere in the file, so these are figures as shown.
    const shown = ["5", "5.0", "5.00"].map((amount, turn) =>
      send(turn * 10, A, B, amount, { asset: "THING", amount_units: null }),
    );
    const finding = one(find(shown), "fixed-size-transfers");
    expect(finding.totals).toMatchObject([{ units: 1500n, decimals: 2, symbol: "THING" }]);
    expect(finding.gaps).toEqual([
      "3 amounts are figures as their source shows them, not base units.",
    ]);
  });
});

describe("2. descending denominations", () => {
  const sizes = ["100", "100", "10", "1", "1", "0.1"];
  const burst = () => deposits(0, 30, A, sizes);
  const balance = (amount: string, seconds = -600): Partial<Node> => ({
    address: A,
    balances: [{ chain: "ethereum", asset: "ETH", amount, timestamp_utc: at(seconds) }],
  });

  it("finds them, and says the split wasn't checked when the balance isn't known", () => {
    const finding = one(find(burst()), "descending-denominations");
    expect(finding.metrics).toMatchObject({ greedySplit: "not checked", heldBefore: null });
    expect(finding.totals).toMatchObject([{ units: 2121n * 10n ** 17n, decimals: 18 }]);
    expect(finding.statement).toContain(
      "none larger than the one before: 2 of 100 ETH, 1 of 10 ETH, 2 of 1 ETH and 1 of 0.1 ETH.",
    );
    expect(finding.gaps).toEqual([
      "What it held before the first deposit isn't known, so the split wasn't checked.",
    ]);
  });

  it("checks the counts against a balance the case states", () => {
    const matching = one(find(burst(), [balance("212.15")]), "descending-denominations");
    expect(matching.metrics).toMatchObject({ greedySplit: "matches", heldBefore: "212.15" });
    expect(matching.gaps).toEqual([]);
    const other = one(find(burst(), [balance("350")]), "descending-denominations");
    expect(other.metrics.greedySplit).toBe("differs");
    expect(other.statement).toContain("are not the counts");
  });

  it("checks them against a ledger the case says is complete", () => {
    const events = [send(-900, B, A, "212.15"), ...burst()];
    const known = one(find(events, [ledger(A)]), "descending-denominations");
    expect(known.metrics).toMatchObject({ greedySplit: "matches", heldBefore: "212.15" });
    expect(one(find(events), "descending-denominations").metrics.greedySplit).toBe("not checked");
  });

  it("doesn't use a balance with a transfer after it", () => {
    const events = [send(-300, B, A, "5"), ...burst()];
    const finding = one(find(events, [balance("212.15")]), "descending-denominations");
    expect(finding.metrics.greedySplit).toBe("not checked");
  });

  it("isn't there when the sizes rise, or are all one size", () => {
    expect(only(find(deposits(0, 30, A, ["1", "10", "100"])), "descending-denominations")).toEqual(
      [],
    );
    expect(only(find(deposits(0, 30, A, ["10", "10", "10"])), "descending-denominations")).toEqual(
      [],
    );
  });

  it("starts again when new money comes in partway", () => {
    const events = [
      ...deposits(0, 30, A, ["10", "1", "0.1"]),
      send(70, B, A, "11.1"),
      ...deposits(100, 30, A, ["10", "1", "0.1"]),
    ];
    expect(only(find(events), "descending-denominations")).toHaveLength(2);
    const unfunded = events.filter(({ from }) => from !== B);
    expect(only(find(unfunded), "descending-denominations")).toEqual([]);
  });

  it("reads on past a deposit that failed and was tried again, and nothing else", () => {
    const before = deposits(0, 30, A, ["100", "10"]);
    const later = deposits(500, 30, A, ["10", "1"]);
    const failed = (amount: string, to = ROUTER) => send(60, A, to, amount, { status: "failed" });
    const read = (...more: Event[]) =>
      only(find([...before, ...more, ...later]), "descending-denominations");
    const [finding, ...others] = read(failed("10"));
    expect(others).toEqual([]);
    expect(finding?.txs).toHaveLength(4);
    expect(finding?.metrics.failedBetween).toBe(1);
    expect(finding?.gaps).toContain(
      "1 failed deposit came in between, each before one of the same size that went through.",
    );
    expect(read()).toEqual([]);
    expect(read(failed("1"))).toEqual([]);
    expect(read(failed("10", B))).toEqual([]);
    expect(read(failed("10"), send(300, B, A, "11"))).toEqual([]);
  });

  it("goes by nonce within one second, and says when the case gives no order", () => {
    const together = (order: readonly (number | undefined)[]) =>
      ["100", "10", "1"].map((size, turn) => {
        const nonce = order[turn];
        return send(0, A, ROUTER, size, nonce === undefined ? {} : { nonce });
      });
    expect(one(find(together([7, 8, 9])), "descending-denominations").gaps).toHaveLength(1);
    expect(only(find(together([9, 8, 7])), "descending-denominations")).toEqual([]);
    expect(
      one(find(together([undefined, undefined, undefined])), "descending-denominations").gaps,
    ).toContain(
      "2 deposits came in the same second as the one before, and the case doesn't give their order.",
    );
  });
});

describe("3. cadence and cycles", () => {
  it("finds a regular interval, and says how regular", () => {
    const finding = one(
      find([0, 36, 72, 120, 156, 192].map((seconds) => send(seconds, A, ROUTER, "1"))),
      "deposit-cadence",
    );
    expect(finding.metrics).toMatchObject({
      variant: "interval",
      medianSeconds: 36,
      gapsNear: 5,
      gaps: 5,
    });
    expect(finding.statement).toContain(
      "The middle gap between them was 36 seconds, and 5 of the 5 gaps were within 12 seconds of it.",
    );
  });

  it("finds none in an uneven burst, a short one or one block", () => {
    const from = (times: readonly number[]) =>
      only(find(times.map((seconds) => send(seconds, A, ROUTER, "1"))), "deposit-cadence");
    expect(from([0, 5, 95, 110, 220, 250])).toEqual([]);
    expect(from([0, 36, 72])).toEqual([]);
    expect(from([0, 36, 72, 108])).toHaveLength(1);
    expect(from([0, 0, 0, 0, 0, 0])).toEqual([]);
  });

  it("says when the nonces run on, counting a failed one, and nothing when it has none", () => {
    const run = (nonces: readonly number[], failed?: number) => [
      ...nonces.map((nonce, turn) => send(turn * 36, A, ROUTER, "1", { nonce })),
      ...(failed === undefined
        ? []
        : [send(50, A, ROUTER, "1", { nonce: failed, status: "failed" })]),
    ];
    const said = (events: readonly Event[]) => {
      const { metrics, statement } = one(find(events), "deposit-cadence");
      return [metrics.consecutiveNonces, statement.includes("consecutive")];
    };
    expect(said(run([4, 5, 6, 7]))).toEqual([true, true]);
    expect(said(run([4, 5, 7, 8], 6))).toEqual([true, true]);
    expect(said(run([4, 5, 7, 8]))).toEqual([false, false]);
    expect(said(deposits(0, 36, A, ["1", "1", "1", "1"]))).toEqual([null, false]);
  });

  const cycle = (start: number) => deposits(start, 60, A, ["10", "1"]);

  it("counts runs that each start after new money", () => {
    const refills = [send(3000, B, A, "11"), send(8000, C, A, "6"), send(8100, C, A, "5")];
    const events = [...cycle(0), ...cycle(4000), ...cycle(9000), ...refills];
    const finding = one(find(events), "deposit-cadence", "cycles");
    expect(finding.metrics).toMatchObject({ cycles: 3, deposits: 6 });
    expect(finding.totals).toMatchObject([
      { of: "deposited", units: 33n * 10n ** 18n, transfers: 6 },
      { of: "received", units: 22n * 10n ** 18n, transfers: 3 },
    ]);
    expect(finding.edges).toHaveLength(9);
    expect(finding.statement).toContain("in 3 separate runs");
    expect(finding.statement).toContain("Each of those began with a larger size");
  });

  it("doesn't count a run that starts more than a day after the new money", () => {
    const later = (wait: number) =>
      only(find([...cycle(0), send(1000, B, A, "11"), ...cycle(1000 + wait)]), "deposit-cadence");
    expect(later(86_400)).toHaveLength(1);
    expect(later(86_401)).toEqual([]);
  });

  it("doesn't count a pause with no new money, or money back from the mixer", () => {
    const paused = [...cycle(0), ...cycle(4000)];
    expect(only(find(paused), "deposit-cadence")).toEqual([]);
    expect(only(find([...paused, send(2000, ROUTER, A, "1")]), "deposit-cadence")).toEqual([]);
  });
});

describe("4. overlapping deposits", () => {
  const both = () => [
    ...deposits(0, 40, A, ["10", "10", "10", "1"]),
    ...deposits(20, 40, B, ["1", "1", "0.1"]),
  ];

  it("finds two wallets a transfer connects, and keeps them two", () => {
    const events = [...both(), send(-500, A, B, "3")];
    const finding = one(find(events), "overlapping-deposits");
    expect(finding).toMatchObject({
      subjects: [id(A), id(B)],
      start: at(20),
      end: at(100),
      metrics: { signals: "direct transfer", overlapSeconds: 80 },
      totals: [
        { wallet: id(A), units: 31n * 10n ** 18n },
        { wallet: id(B), units: 21n * 10n ** 17n },
      ],
    });
    expect(finding.txs).toHaveLength(8);
    const index = indexOf(events);
    const nodes = index.graph.order;
    detectPatterns(index);
    expect(index.graph.order).toBe(nodes);
  });

  it("takes one funder of both, or one wallet both sent to, as what connects them", () => {
    const funded = [...both(), send(-900, C, A, "40"), send(-800, C, B, "3")];
    expect(one(find(funded), "overlapping-deposits").metrics.signals).toBe("shared funder");
    const paid = [...both(), send(900, A, D, "2"), send(950, B, D, "2")];
    expect(one(find(paid), "overlapping-deposits").metrics.signals).toBe("shared recipient");
  });

  // Every deposit three blocks after the last, as a script that waits for confirmations makes them.
  const steady = (start: number, from: string, block?: number) =>
    [0, 1, 2, 3, 4].map((turn) =>
      send(start + turn * 36, from, ROUTER, "1", {
        ...(block !== undefined && { block: block + turn * 3 }),
      }),
    );

  it("takes a shared second and a shared rhythm together, and says strangers can share both", () => {
    const finding = one(find([...steady(0, A), ...steady(72, B)]), "overlapping-deposits");
    expect(finding.metrics.signals).toBe("same second, same rhythm");
    expect(finding.statement).toContain(
      "Both deposited in the same second 3 times, first at 2026-11-02 12:01:12 UTC. The middle gap between deposits was 36 seconds in both bursts.",
    );
    expect(finding.gaps).toEqual([
      "Unrelated wallets that use a mixer at the same time can share these by chance.",
    ]);
    expect(finding.subjects).toEqual([id(A), id(B)]);
  });

  it("goes by the block where the case gives it", () => {
    const blocks = find([...steady(0, A, 100), ...steady(72, B, 106)]);
    expect(one(blocks, "overlapping-deposits").metrics.signals).toBe("same block, same rhythm");
    // The times agree and the blocks don't: the blocks are what the chain says.
    const apart = find([...steady(0, A, 100), ...steady(72, B, 107)]);
    expect(only(apart, "overlapping-deposits")).toEqual([]);
  });

  it("finds nothing in a shared rhythm alone, or a shared second alone", () => {
    const rhythm = [...steady(0, A), ...steady(80, B)];
    expect(only(find(rhythm), "overlapping-deposits")).toEqual([]);
    const uneven = [36, 60, 100, 170].map((seconds) => send(seconds, B, ROUTER, "1"));
    const second = [...steady(0, A), ...uneven];
    expect(only(find(second), "overlapping-deposits")).toEqual([]);
    // One is enough only for whoever asks for that.
    for (const events of [rhythm, second])
      expect(
        only(detectPatterns(indexOf(events), { minWeakSignals: 1 }), "overlapping-deposits"),
      ).toHaveLength(1);
  });

  it("needs the bursts to start within half an hour", () => {
    const long = Array.from({ length: 20 }, (_, turn) => send(turn * 100, A, ROUTER, "1"));
    const events = (start: number) => [
      ...long,
      ...deposits(start, 40, B, ["1", "1"]),
      send(-500, A, B, "3"),
    ];
    expect(only(find(events(1800)), "overlapping-deposits")).toHaveLength(1);
    expect(only(find(events(1801)), "overlapping-deposits")).toEqual([]);
  });

  it("finds nothing between unrelated wallets that only share the mixer", () => {
    expect(only(find(both()), "overlapping-deposits")).toEqual([]);
    const apart = [...both(), send(-900, C, A, "40"), send(-800, D, B, "3")];
    expect(only(find(apart), "overlapping-deposits")).toEqual([]);
  });

  it("never links two wallets through a service", () => {
    const quiet = (events: readonly Event[], nodes?: readonly Partial<Node>[]) =>
      expect(only(find([...both(), ...events], nodes), "overlapping-deposits")).toEqual([]);
    // An exchange the case names, the wrapped coin's contract, a bridge, and the mixer itself.
    const exchange = { address: C, role: "coinbase_labelled", label: "Hot" } as const;
    quiet([send(-900, C, A, "40"), send(-800, C, B, "3")], [exchange]);
    quiet([send(-900, WETH, A, "40"), send(-800, WETH, B, "3")]);
    quiet(
      [send(-900, D, A, "40"), send(-800, D, B, "3")].map((event) => ({
        ...event,
        kind: "bridge_arrival",
      })),
    );
    quiet([send(-900, ROUTER, A, "1"), send(-800, ROUTER, B, "1")]);
    // A drained contract pays whoever finds the hole, strangers included.
    quiet(
      [send(-900, D, A, "40"), send(-800, D, B, "3")].map((event) => ({
        ...event,
        kind: "aggregated_drain",
      })),
    );
    // One the case doesn't name, that paid a dozen wallets.
    const others = Array.from({ length: 10 }, (_, turn) =>
      send(-700 + turn, C, wallet((16 + turn).toString(16)), "1"),
    );
    quiet([send(-900, C, A, "40"), send(-800, C, B, "3"), ...others]);
  });

  it("needs the bursts to overlap", () => {
    const events = [
      ...deposits(0, 40, A, ["10", "10"]),
      ...deposits(500, 40, B, ["10", "10"]),
      send(-500, A, B, "3"),
    ];
    expect(only(find(events), "overlapping-deposits")).toEqual([]);
  });
});

describe("5. forwarding what came in", () => {
  it("finds a fan-in sent on, and gives its share exactly", () => {
    const events = [
      send(0, B, A, "100"),
      send(600, C, A, "100"),
      send(900, D, A, "50.5"),
      send(4000, A, E, "200"),
      send(4100, A, E, "50"),
    ];
    const finding = one(find(events), "inflow-forwarding");
    expect(finding).toMatchObject({
      subjects: [id(A)],
      metrics: { variant: "fan-in", inflows: 3, senders: 3, percentSent: "99.80" },
      totals: [
        { of: "received", units: 2505n * 10n ** 17n },
        { of: "sent", units: 250n * 10n ** 18n },
      ],
    });
    expect(finding.edges).toHaveLength(5);
    expect(finding.statement).toBe(
      "0xa1a1…a1a1 received 250.5 ETH on Ethereum in 3 transfers between 2026-11-02 12:00:00 and 12:15:00 UTC, then sent 250 ETH in 2 transfers by 2026-11-02 13:08:20 UTC, 99.80% of it.",
    );
  });

  it("names a bridge and an unwrap by what the source says, or by the contract", () => {
    const bridged = [send(0, B, A, "20", { kind: "bridge_arrival" }), send(60, A, C, "20")];
    expect(one(find(bridged), "inflow-forwarding").metrics).toMatchObject({
      variant: "bridge",
      bridgeArrivals: 1,
    });
    const unwrapped = [send(0, WETH, A, "20"), send(60, A, C, "20")];
    expect(one(find(unwrapped), "inflow-forwarding").metrics.variant).toBe("unwrap");
    const single = [send(0, B, A, "20"), send(60, A, C, "19")];
    expect(one(find(single), "inflow-forwarding").metrics.variant).toBe("single inflow");
  });

  it("wants two senders within a day for a fan-in, or a bridge or an unwrap", () => {
    const two = (from: string, wait: number, more: Partial<Event> = {}) =>
      only(
        find([
          send(0, B, A, "10", more),
          send(wait, from, A, "10", more),
          send(wait + 60, A, D, "20"),
        ]),
        "inflow-forwarding",
      ).map(({ metrics }) => metrics.variant);
    expect(two(C, 86_400)).toEqual(["fan-in"]);
    expect(two(B, 600)).toEqual([]);
    expect(two(B, 600, { kind: "unwrap" })).toEqual(["unwrap"]);
    expect(two(B, 600, { kind: "bridge_arrival" })).toEqual(["bridge"]);
    // The first came in too long before: 20 went out where 10 came in.
    expect(two(C, 86_401)).toEqual([]);
  });

  it("needs 90 percent, within 24 hours of the last that came in", () => {
    const day = 24 * 60 * 60;
    const sentOn = (seconds: number, amount: string) =>
      only(find([send(0, B, A, "100"), send(seconds, A, C, amount)]), "inflow-forwarding");
    expect(sentOn(day, "90")).toHaveLength(1);
    expect(sentOn(day, "89.999999999999999999")).toEqual([]);
    expect(sentOn(day + 1, "90")).toEqual([]);
  });

  it("doesn't take older money going out for what just came in", () => {
    expect(only(find([send(0, B, A, "0.01"), send(60, A, C, "3")]), "inflow-forwarding")).toEqual(
      [],
    );
    const older = [send(0, B, A, "100"), send(60, A, C, "99"), send(120, A, C, "50")];
    const finding = one(find(older), "inflow-forwarding");
    expect(finding.metrics.percentSent).toBe("99.00");
    expect(finding.edges).toHaveLength(2);
  });

  it("doesn't take wrapping a coin for sending it on, or one asset for another", () => {
    expect(only(find([send(0, B, A, "9"), send(60, A, WETH, "9")]), "inflow-forwarding")).toEqual(
      [],
    );
    const swapped = [
      send(0, B, A, "9"),
      send(60, A, C, "9", { asset: "DAI", amount_units: wei("9") }),
    ];
    expect(only(find(swapped), "inflow-forwarding")).toEqual([]);
  });

  it("says when a row is several transfers added up", () => {
    const events = [send(0, B, A, "30", { kind: "aggregated_drain" }), send(60, A, C, "30")];
    expect(one(find(events), "inflow-forwarding").gaps).toEqual([
      "1 row adds several transfers up under one transaction.",
    ]);
  });
});

describe("6. near-complete outflow", () => {
  const events = () => [
    send(0, B, A, "80"),
    send(3 * 86_400, A, C, "50"),
    send(3 * 86_400 + 60, A, D, "29.95"),
  ];
  const state = (amount: string, seconds: number): Partial<Node> => ({
    address: A,
    balances: [{ chain: "ethereum", asset: "ETH", amount, timestamp_utc: at(seconds) }],
  });

  it("goes by a ledger the case says is complete, and cites all of it", () => {
    const finding = one(find(events(), [ledger(A)]), "near-complete-outflow");
    expect(finding.metrics).toEqual({ basis: "complete ledger", left: "0.05", sent: "79.95" });
    expect(finding.edges).toHaveLength(3);
    expect(finding.statement).toContain(
      "By the case's ledger that left 0.05 ETH, before network fees.",
    );
  });

  it("goes by a balance stated after, or one before", () => {
    const later = one(find(events(), [state("0.049", 4 * 86_400)]), "near-complete-outflow");
    expect(later.metrics).toMatchObject({ basis: "stated balance", left: "0.049" });
    const earlier = one(find(events(), [state("80", 86_400)]), "near-complete-outflow");
    expect(earlier.metrics).toMatchObject({ basis: "opening balance", left: "0.05" });
    expect(earlier.gaps).toHaveLength(1);
  });

  it("says nothing when the balance isn't known, or the ledger can't be whole", () => {
    expect(only(find(events()), "near-complete-outflow")).toEqual([]);
    const short = events().filter(({ from }) => from !== B);
    expect(only(find(short, [ledger(A)]), "near-complete-outflow")).toEqual([]);
  });

  it("wants 95 percent of what was held to go in one burst", () => {
    const found = (held: string, sent: readonly (readonly [number, string])[]) =>
      only(
        find(
          [send(0, B, A, held), ...sent.map(([seconds, amount]) => send(seconds, A, C, amount))],
          [ledger(A)],
        ),
        "near-complete-outflow",
      ).map(({ metrics }) => metrics.sent);
    expect(found("1", [[60, "0.95"]])).toEqual(["0.95"]);
    expect(found("1", [[60, "0.949"]])).toEqual([]);
    const [half, rest] = [[60, "50"] as const, (seconds: number) => [seconds, "29.95"] as const];
    expect(found("80", [half, rest(180)])).toEqual(["79.95"]);
    // More than 120 seconds on, it is the last burst that empties what was left.
    expect(found("80", [half, rest(181)])).toEqual(["29.95"]);
  });

  it("says nothing when 0.1 ETH or more is left", () => {
    const left = [send(0, B, A, "80"), send(60, A, C, "79.9")];
    expect(only(find(left, [ledger(A)]), "near-complete-outflow")).toEqual([]);
  });
});

describe("what the rules leave out", () => {
  const five = (more: Partial<Event> = {}) =>
    [0, 36, 72, 108, 144].map((seconds) => send(seconds, A, ROUTER, "10", more));

  it("finds nothing in a single mixer deposit", () => {
    expect(find([send(0, A, ROUTER, "100")])).toEqual([]);
  });

  it("never counts a failed transaction, and keeps it apart from the money", () => {
    const events = [send(0, A, ROUTER, "10"), ...five({ status: "failed" })];
    const files = filesOf(events);
    const index = buildIndex(files);
    expect(index.problems).toEqual([]);
    expect(index.edgesByKind.get("funds")?.size).toBe(1);
    expect(detectPatterns(index)).toEqual([]);
    expect(index.graph.getNodeAttributes(id(A))).toMatchObject({
      failed: Array.from({ length: 5 }, () => ({ to: ROUTER, amount: "10" })),
    });
  });

  it("skips what a marked lookalike sent, and still counts money sent to one", () => {
    const fake = { address: C, role: "lookalike" } as const;
    const bait = [0, 10, 20, 30].map((seconds) => send(seconds, C, A, "0.0001"));
    const lured = [40, 50, 60].map((seconds) => send(seconds, A, C, "5"));
    expect(find(bait, [fake]).map(({ rule }) => rule)).toEqual(["lookalike-transfers"]);
    const found = find([...bait, ...lured], [fake]);
    expect(found.map(({ rule }) => rule)).toEqual(["lookalike-transfers", "fixed-size-transfers"]);
    expect(found[1]?.txs).toEqual(lured.map(({ tx }) => tx));
  });

  it("never reads one chain's mixer, or transfers, into another's", () => {
    const onBase = find(five({ chain: "base" }));
    expect(onBase.map(({ rule }) => rule)).toEqual(["fixed-size-transfers"]);
    expect(onBase[0]?.metrics.mixer).toBeNull();
    const split = [0, 10, 20, 30].map((seconds, turn) =>
      send(seconds, A, B, "5", { chain: turn % 2 ? "base" : "optimism" }),
    );
    expect(find(split)).toEqual([]);
  });

  it("skips a transfer with no exact time or no transaction, and says so", () => {
    const events = five();
    const files = filesOf(events).map((file) =>
      file.path === FLOW_TABLE
        ? {
            ...file,
            content: file.content
              .replace(at(144), "2026-11-02")
              .replace(events[0]?.tx as string, ""),
          }
        : file,
    );
    const finding = one(detectPatterns(buildIndex(files)), "fixed-size-transfers");
    expect(finding.txs).toEqual(events.slice(1, 4).map(({ tx }) => tx));
    expect(finding.gaps).toEqual([
      "1 other transfer here has no exact time and is left out.",
      "1 other transfer here has no transaction and is left out.",
    ]);
  });

  it("counts a transfer two files record once, and one they disagree on not at all", () => {
    const files = filesOf(five());
    const table = files.find(({ path }) => path === FLOW_TABLE) as CaseFile;
    const copy = { path: "transfers/again.csv", content: table.content };
    expect(detectPatterns(buildIndex([...files, copy]))[0]?.totals).toMatchObject([
      { units: 50n * 10n ** 18n, transfers: 5 },
    ]);
    const twice = `${table.content}${table.content.split("\n")[1]}\n`;
    const finding = one(
      detectPatterns(buildIndex([...files, { ...copy, content: twice }])),
      "fixed-size-transfers",
    );
    expect(finding.totals).toMatchObject([{ transfers: 4 }]);
    expect(finding.gaps[0]).toContain("sources that disagree");
  });

  it("leaves Solana out of the six rules on behaviour", () => {
    expect(DEFAULT_PATTERN_CONFIG.chains).toEqual(["ethereum", "base", "optimism"]);
  });
});

/** A case that sets off all six rules on behaviour. */
const everything = () => [
  send(-900, B, A, "212.15", { kind: "bridge_arrival", block: 90 }),
  ...["100", "100", "10", "1", "1", "0.1"].map((size, turn) =>
    send(turn * 36, A, ROUTER, size, { block: 100 + turn, nonce: turn, transaction_index: 3 }),
  ),
  send(-300, A, C, "0.01"),
  send(5000, B, A, "11.1"),
  ...deposits(6000, 36, A, ["10", "1", "0.1"]),
  ...deposits(30, 36, C, ["1", "1", "1"]),
];
const known = [ledger(A)];

describe("a finding", () => {
  const findings = find(everything(), known);

  it("comes from each of the six rules on behaviour here", () => {
    const six = Object.keys(PATTERN_RULES).slice(0, 6);
    const rules = new Set<string>(findings.map(({ rule }) => rule));
    expect(six.filter((rule) => !rules.has(rule))).toEqual([]);
  });

  it("is the same however the transfers are ordered", () => {
    made = 0;
    const events = everything();
    const settle = (shuffled: readonly Event[]) => {
      const index = indexOf(shuffled, known);
      // An edge's id is the line it is on (ADR-032); the transfer it is stays the same.
      const transferOf = (edge: string) =>
        (index.graph.getEdgeAttributes(edge) as GraphEdgeOf<"funds">).transfer;
      return detectPatterns(index).map((finding) => ({
        ...finding,
        edges: finding.edges.map(transferOf),
      }));
    };
    const straight = settle(events);
    expect(straight.length).toBeGreaterThan(6);
    expect(settle([...events].reverse())).toEqual(straight);
    // A fixed shuffle: 7 and the number of transfers share no factor.
    const shuffled = events.map((_, turn) => events[(turn * 7 + 3) % events.length] as Event);
    expect(new Set(shuffled).size).toBe(events.length);
    expect(settle(shuffled)).toEqual(straight);
  });

  it("has an id of its own, and cites transactions and edges the case holds", () => {
    const { graph } = indexOf(everything(), known);
    expect(new Set(findings.map((finding) => finding.id)).size).toBe(findings.length);
    for (const finding of detectPatterns(indexOf(everything(), known))) {
      expect(finding.edges.length).toBeGreaterThan(0);
      expect(finding.subjects.length).toBeGreaterThan(0);
      expect(Date.parse(finding.start)).toBeLessThanOrEqual(Date.parse(finding.end));
      for (const subject of finding.subjects) expect(graph.hasNode(subject)).toBe(true);
    }
    for (const { subjects } of findings) expect(subjects).not.toContain(id(ROUTER));
  });

  it("says what moved, and never who, whose or how sure", () => {
    for (const { statement, gaps } of findings)
      for (const text of [statement, ...gaps]) {
        expect(text).not.toMatch(/[—–]/);
        expect(text).not.toMatch(
          /\b(?:owns?|owner|controls?|controlled|belongs?|same (?:person|operator|entity)|launder\w*|hacker|attacker|verified|confidence|likely|probably)\b/i,
        );
        if (text === statement) expect(text).toMatch(/\d{2}:\d{2}:\d{2}(?: UTC|:)/);
      }
  });

  it("leaves the case as it was", () => {
    const index = indexOf(everything(), known);
    const before = snapshotIndex(index);
    detectPatterns(index);
    expect(snapshotIndex(index)).toEqual(before);
  });
});

describe("patterns in the query API", () => {
  it("gives all of them, a wallet's, or a transaction's", () => {
    const events = everything();
    const index = indexOf(events, known);
    const api = createQueryApi(index);
    const all = api.patterns();
    expect(all).toEqual(detectPatterns(index));
    expect(api.run({ type: "patterns", id: id(C) })).toEqual(
      all.filter(({ subjects }) => subjects.includes(id(C))),
    );
    const tx = events[1]?.tx as string;
    expect(api.patterns(nodeId.tx("ethereum", tx))).toEqual(
      all.filter(({ txs }) => txs.includes(tx)),
    );
    expect(api.patterns("wallet:ethereum:none")).toEqual([]);
    expect(createQueryApi(restoreIndex(snapshotIndex(index))).patterns()).toEqual(all);
  });

  it("works them out once an index, and again only after it changes", () => {
    const [firstThree, more] = [
      [0, 30, 60].map((seconds) => send(seconds, A, B, "5")),
      [send(90, A, B, "5")],
    ];
    const live = createIncrementalIndex(filesOf(firstThree));
    const api = createQueryApi(live.index);
    const before = patternsOf(live.index);
    expect(patternsOf(live.index)).toBe(before);
    expect(createQueryApi(live.index).patterns()[0]).toBe(before[0]);
    const heard: number[] = [];
    api.subscribe({ type: "patterns", id: id(A) }, (found) =>
      heard.push(found[0]?.txs.length ?? 0),
    );

    const content = filesOf([...firstThree, ...more]).find(({ path }) => path === FLOW_TABLE)
      ?.content as string;
    const change = live.apply([{ type: "changed", path: FLOW_TABLE, content }]);
    // Even before anyone passes the change on: the index itself is what changed.
    expect(patternsOf(live.index)).not.toBe(before);
    api.changed(change);
    expect(heard).toEqual([3, 4]);
    expect(api.patterns()).toEqual(detectPatterns(buildIndex(filesOf([...firstThree, ...more]))));

    api.changed(live.apply([{ type: "removed", path: FLOW_TABLE }]));
    expect(api.patterns()).toEqual([]);
    expect(heard).toEqual([3, 4, 0]);
  });
});
