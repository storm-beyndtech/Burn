import { describe, expect, it } from "vitest";
import {
  buildIndex,
  DEFAULT_PATTERN_CONFIG,
  detectPatterns,
  FLOW_TABLE,
  KNOWN_TOKENS,
} from "../src";
import { findLookalikes, likeness } from "../src/patterns/lookalikes";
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

const RULE = "lookalike-transfers";
const V = address("a1", "a1");
const REAL = address("c0de", "3", "7f7f");
/** The same four characters at each end, and another address in between. */
const FAKE = address("c0de", "5", "7f7f");
const OTHER = address("d4", "d4");
const setAside = (events: readonly Event[], nodes?: Parameters<typeof indexOf>[1]) =>
  [...findLookalikes(indexOf(events, nodes), DEFAULT_PATTERN_CONFIG).setAside.values()].map(
    ({ move, kind }) => [move.tx, kind],
  );

describe("how alike two addresses are", () => {
  it("counts the characters they share at each end", () => {
    expect(likeness(REAL, FAKE)).toEqual({ start: 4, end: 4 });
    expect(likeness(address("abc", "1", "4567"), address("abc", "2", "4567"))).toEqual({
      start: 3,
      end: 4,
    });
  });

  it("takes seven hex characters with three at each end, and no fewer", () => {
    expect(likeness(address("abc", "1", "456"), address("abc", "2", "456"))).toBeNull();
    expect(likeness(address("ab", "1", "45678901"), address("ab", "2", "45678901"))).toBeNull();
    expect(likeness(address("abcdef01", "1", "45"), address("abcdef01", "2", "45"))).toBeNull();
    expect(likeness(REAL, REAL)).toBeNull();
  });

  it("never compares two kinds of address", () => {
    expect(likeness(REAL, "4AV2Qzp3N4c9RfzyEbNZs2wqWfW4EwKnnxFAZCndvfGh")).toBeNull();
  });
});

describe("the lookalike filter", () => {
  const paid = send(0, V, REAL, "1000", { asset: "USDC" });
  const speck = send(60, FAKE, V, "0.0001", { asset: "USDC" });
  const nothing = send(90, V, FAKE, "0", { asset: "USDC" });

  it("sets aside a speck from a near-copy, and nothing sent to one, and says why", () => {
    const finding = only(find(RULE, [paid, speck, nothing]));
    expect(finding).toMatchObject({
      version: 1,
      tier: "derived",
      subjects: [id(V), id(FAKE)],
      start: at(60),
      end: at(90),
      metrics: { lookalikes: 1, dust: 1, nothing: 1, tokens: 0, markedByCase: 0, foundByRule: 2 },
      gaps: [],
    });
    // The real payment is the reason, so it is cited too.
    expect(finding.txs).toEqual([paid.tx, speck.tx, nothing.tx]);
    // Two that copy each other read the same when shortened, so both are written out.
    expect(finding.statement).toContain(
      `${FAKE} matches the first 4 and last 4 characters of ${REAL}, which 0xa1a1…a1a1 sent 1,000 USDC at 2026-11-02 12:00:00 UTC, 60 seconds before`,
    );
    expect(finding.notes?.[id(FAKE)]).toMatch(/^Set aside: 0xc0de5/);
    expect(finding.totals).toMatchObject([{ of: "set aside", asset: "USDC", units: 100n }]);
    expectPlainWords([finding]);
  });

  it("runs before the other rules, which don't see what it set aside", () => {
    // Specks from three near-copies would be a fan-in that A forwarded.
    const copies = ["5", "6", "7"].map((fill) => address("c0de", fill, "7f7f"));
    const events = [
      send(0, V, REAL, "50"),
      ...copies.map((copy, turn) => send(10 + turn, copy, V, "0.0009")),
      send(30, V, OTHER, "0.0027"),
    ];
    expect(find("inflow-forwarding", events)).toEqual([]);
    expect(only(find(RULE, events)).metrics.lookalikes).toBe(3);
  });

  it("is the same however the transfers are ordered", () => {
    expectAnyOrder(RULE, [paid, speck, nothing, send(5, V, OTHER, "3"), send(100, OTHER, V, "2")]);
  });

  describe("never hides a real payment", () => {
    it("keeps money the wallet sent to the near-copy, and points at it", () => {
      const lost = send(200, V, FAKE, "250000", { asset: "USDC" });
      expect(setAside([paid, speck, lost])).toEqual([[speck.tx, "dust"]]);
      expect(only(find(RULE, [paid, speck, lost])).gaps).toEqual([
        `0xa1a1…a1a1 also sent 250,000 USDC to ${FAKE} in 1 transfer, first at 2026-11-02 12:03:20 UTC. That is counted as money.`,
      ]);
    });

    it("keeps even a small payment to it, since only the wallet can have sent one", () => {
      expect(setAside([paid, send(60, V, FAKE, "0.0001", { asset: "USDC" })])).toEqual([]);
    });

    it("keeps more than a speck from a near-copy", () => {
      expect(setAside([paid, send(60, FAKE, V, "0.02", { asset: "USDC" })])).toEqual([]);
      expect(setAside([paid, send(60, FAKE, V, "0.01", { asset: "USDC" })])).toHaveLength(1);
      expect(setAside([paid, send(60, FAKE, V, "0.0011")])).toEqual([]);
    });

    it("keeps a speck from an address the wallet had dealt with itself, whatever it looks like", () => {
      const both = [send(-50, V, FAKE, "12"), paid, speck];
      expect(setAside(both)).toEqual([]);
    });

    it("keeps a speck that came before the payment, long after it, or with no payment at all", () => {
      expect(setAside([send(-5, FAKE, V, "0.0001"), paid])).toEqual([]);
      expect(setAside([paid, send(7 * 86_400 + 1, FAKE, V, "0.0001")])).toEqual([]);
      expect(setAside([paid, send(7 * 86_400, FAKE, V, "0.0001")])).toHaveLength(1);
      expect(setAside([speck, send(0, OTHER, REAL, "5")])).toEqual([]);
    });

    it("keeps a speck from an address that copies nobody", () => {
      const near = address("c0de", "5", "7f"); // Only two characters at the end.
      expect(setAside([paid, send(60, near, V, "0.0001"), send(61, OTHER, V, "0.0001")])).toEqual(
        [],
      );
    });

    it("counts money sent to an address the case marks as a lookalike", () => {
      // An address a trace set aside can turn out to be a working wallet.
      const sent = send(30, V, FAKE, "7.2");
      const nodes = [{ address: FAKE, role: "lookalike" as const }];
      const events = [send(0, OTHER, V, "7.3"), sent, send(40, FAKE, V, "0.0001")];
      expect(setAside(events, nodes)).toEqual([[events[2]?.tx, "dust"]]);
      expect(find("inflow-forwarding", events, nodes).flatMap(({ txs }) => txs)).toContain(sent.tx);
      expect(only(find(RULE, events, nodes)).gaps[0]).toContain("counted as money");
    });

    it("sets nothing aside among thousands of strangers who send specks", () => {
      let state = 7;
      const digit = () => {
        state = (state * 48_271) % 2_147_483_647;
        return (state % 16).toString(16);
      };
      const stranger = () => `0x${Array.from({ length: 40 }, digit).join("")}`;
      const payees = Array.from({ length: 300 }, (_, turn) => send(turn, V, stranger(), "5"));
      const specks = Array.from({ length: 3_000 }, (_, turn) =>
        send(1_000 + turn, stranger(), V, "0.0001"),
      );
      expect(setAside([...payees, ...specks])).toEqual([]);
    });
  });

  it("sets aside on the case's word what it marks, and says when no copied address is there", () => {
    const finding = only(find(RULE, [speck], [{ address: FAKE, role: "lookalike" }]));
    expect(finding.metrics).toMatchObject({ markedByCase: 1, foundByRule: 0 });
    expect(finding.statement).toContain(`The case calls ${FAKE} a lookalike`);
    expect(finding.statement).toContain("Nothing in the case shows which address it copies.");
    expectPlainWords([finding]);
  });

  it("knows which end copies when the case marks the transfer and no address", () => {
    const files = filesOf([paid, nothing]).map((file) =>
      file.path === FLOW_TABLE
        ? { ...file, content: file.content.replace(/,transfer,(?=[^\n]*\n$)/, ",dust,") }
        : file,
    );
    const [finding] = detectPatterns(buildIndex(files)).filter(({ rule }) => rule === RULE);
    expect(finding).toMatchObject({
      subjects: [id(V), id(FAKE)],
      metrics: { nothing: 1, markedByCase: 1, foundByRule: 1 },
    });
  });

  it("points at a marked transfer that is larger than dust", () => {
    const large = send(60, FAKE, V, "40");
    const finding = only(find(RULE, [large], [{ address: FAKE, role: "lookalike" }]));
    expect(finding.gaps).toEqual([
      `1 transfer the case marks as dust is larger than dust: 40 ETH in ${large.tx}.`,
    ]);
  });
});

describe("a made-up token, in a table that gives contracts", () => {
  const usdc = KNOWN_TOKENS.find(({ chain, symbol }) => chain === "ethereum" && symbol === "USDC")
    ?.address as string;
  const MADE_UP = address("bad", "b");
  const row = (
    n: number,
    seconds: number,
    from: string,
    to: string,
    asset: string,
    symbol: string,
    units: string,
  ) => ["ethereum", hash(n), from, to, asset, symbol, units, 6, at(seconds)].join(",");
  const aside = (...rows: string[]) => {
    const index = buildIndex([
      {
        path: "transfers/t.csv",
        content: `chain,tx_hash,from_address,to_address,asset,symbol,units,decimals,block_time\n${rows.join("\n")}\n`,
      },
    ]);
    expect(index.problems).toEqual([]);
    const { setAside: found } = findLookalikes(index, DEFAULT_PATTERN_CONFIG);
    if (found.size > 0) expectPlainWords(detectPatterns(index).filter(({ rule }) => rule === RULE));
    return [...found.values()].map(({ move, kind }) => [move.tx, kind]);
  };
  const paid = row(1, 0, V, REAL, usdc, "USDC", "1234567890");
  const copy = (asset: string, symbol: string, units = "1234567890") =>
    row(2, 30, V, FAKE, asset, symbol, units);

  it("is set aside when it repeats the figure just paid, under the real token's name or none", () => {
    expect(aside(paid, copy(MADE_UP, "USDC"))).toEqual([[hash(2), "token"]]);
    // A name in letters that only look like USDC is no ticker, so it reads as none.
    expect(aside(paid, copy(MADE_UP, ""))).toEqual([[hash(2), "token"]]);
  });

  it("is kept when it is a token the rules know: then the wallet really paid the near-copy", () => {
    expect(aside(paid, copy(usdc, "USDC"))).toEqual([]);
    const usdt = KNOWN_TOKENS.find(({ symbol }) => symbol === "USDT")?.address as string;
    expect(aside(paid, copy(usdt, "USDT"))).toEqual([]);
  });

  it("is kept with another figure, another name, or when the wallet had been sent that token", () => {
    expect(aside(paid, copy(MADE_UP, "USDC", "1234567000"))).toEqual([]);
    expect(aside(paid, copy(MADE_UP, "PEPE"))).toEqual([]);
    expect(
      aside(row(3, -60, OTHER, V, MADE_UP, "USDC", "9000000000"), paid, copy(MADE_UP, "USDC")),
    ).toEqual([]);
  });
});
