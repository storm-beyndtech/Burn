import { describe, expect, it } from "vitest";
import {
  buildIndex,
  FLOW_TABLE,
  type FlowCase,
  type GraphEdgeOf,
  importFlowCase,
  isReported,
} from "../src";

// A synthetic flow case in the shape a trace is exported in (ADR-046). No key, amount, name or
// time here is anyone's.
const key = (byte: string) => `0x${byte.repeat(20)}`;
const hash = (byte: string) => `0x${byte.repeat(32)}`;
const [SOURCE, UNKNOWN, WALLET, DEX, OUT, FAKE] = ["11", "22", "33", "44", "55", "66"].map(key) as [
  string,
  string,
  string,
  string,
  string,
  string,
];

const synthetic = (): FlowCase => ({
  case: { id: "synthetic-flow", title: "A synthetic flow", scope: "One wallet, made up." },
  nodes: [
    { address: SOURCE, role: "coinbase_labelled", label: "Synthetic hot 1", chains: ["ethereum"] },
    { address: UNKNOWN, role: "source_unlabelled", label: "no label confirmed", chains: ["base"] },
    { address: WALLET, role: "cluster", label: "cluster 01", chains: ["ethereum", "base"] },
    { address: DEX, role: "dex_settlement", label: "Settlement", chains: ["ethereum"] },
    {
      address: OUT,
      role: "eth_destination",
      roles: ["eth_destination", "dai_destination"],
      label: "ETH destination",
      chains: ["ethereum"],
    },
    { address: FAKE, role: "lookalike", label: "lookalike", chains: ["ethereum"] },
  ],
  events: [
    event("E1", "base", "01", UNKNOWN, WALLET, "THING", "5", null, "2026-12-01T00:00:00Z"),
    event("E2", "ethereum", "02", SOURCE, WALLET, "USDC", "1000.5", "1000500000"),
    event("E3", "ethereum", "03", WALLET, DEX, "USDC", "1000.0", "1000000000"),
    event("E4", "ethereum", "04", WALLET, OUT, "ETH", "0.25", "250000000000000000"),
    event("E5", "ethereum", "05", FAKE, WALLET, "USDC", "0.0001", "100"),
    event("E6", "ethereum", "06", WALLET, FAKE, "USDC", "0.0", "0"),
    event("E7", "ethereum", "07", WALLET, FAKE, "USDC", "7.0", "7000000", "2026-12-02T12:00:00Z"),
  ],
  timeline: [
    { kind: "onchain", timestamp_utc: "2026-12-02T00:00:00Z", text: "First", tx: hash("02") },
    { kind: "onchain", timestamp_utc: "2026-12-02T12:00:00Z", text: "Last, no hash given" },
    {
      kind: "public_post",
      timestamp_utc: "2026-12-02T13:00:00Z",
      text: "A tracker: it moved",
      url: "https://example.com/post/1",
    },
  ],
  caveats: ["Made up."],
});

function event(
  id: string,
  chain: "ethereum" | "base",
  tx: string,
  from: string,
  to: string,
  asset: string,
  amount: string,
  units: string | null,
  time = "2026-12-02T00:00:00Z",
) {
  return {
    id,
    chain,
    timestamp_utc: time,
    tx: hash(tx),
    from,
    to,
    asset,
    amount,
    amount_units: units,
  };
}

const index = (flow = synthetic()) => buildIndex(importFlowCase(flow));
const transfers = (built = index()) =>
  built.graph
    .mapEdges((_, edge) => edge)
    .filter((edge): edge is GraphEdgeOf<"funds"> => edge.kind === "funds");

describe("importFlowCase", () => {
  it("writes files the index reads with nothing left over", () => {
    const built = index();
    expect(built.problems).toEqual([]);
    expect(built.nodesByKind.get("unresolved") ?? new Set()).toEqual(new Set());
    expect(transfers(built)).toHaveLength(7);
    expect(transfers(built).some(isReported)).toBe(false);
  });

  it("keeps a wallet on two chains two wallets, and says each one's part and chain", () => {
    const { graph } = index();
    expect(graph.getNodeAttributes(`wallet:ethereum:${WALLET}`)).toMatchObject({
      label: "cluster 01, Ethereum",
      part: "Cluster wallet",
      stage: 1,
    });
    expect(graph.getNodeAttributes(`wallet:base:${WALLET}`).label).toBe("cluster 01, Base");
    expect(graph.getNodeAttributes(`wallet:ethereum:${OUT}`)).toMatchObject({
      part: "ETH destination, DAI destination",
      stage: 3,
    });
  });

  it("calls an unconfirmed source unlabelled, and never by the name of a confirmed one", () => {
    const node = index().graph.getNodeAttributes(`wallet:base:${UNKNOWN}`);
    expect(node).toMatchObject({
      label: "Unlabelled 0x2222…2222",
      part: "Unlabelled source",
    });
  });

  it("marks what a lookalike sent and zero-value bait as dust, and never real money", () => {
    const dust = transfers().filter((edge) => edge.dust);
    expect(dust.map((edge) => edge.tx).sort()).toEqual([hash("05"), hash("06")]);
    expect(index().graph.getNodeAttributes(`wallet:ethereum:${FAKE}`)).not.toHaveProperty("stage");
  });

  it("works decimals out from the file, and keeps a figure it can't as written", () => {
    const amounts = new Map(transfers().map(({ tx, amount }) => [tx, amount]));
    expect(amounts.get(hash("02"))).toMatchObject({ units: 1_000_500_000n, decimals: 6 });
    expect(amounts.get(hash("04"))).toMatchObject({
      units: 250_000_000_000_000_000n,
      decimals: 18,
    });
    expect(amounts.get(hash("01"))).toMatchObject({ units: 5n, decimals: 0, displayed: true });
  });

  it("puts each milestone at its transaction, and a post in a statement with its author", () => {
    const { graph, nodesByKind } = index();
    expect(nodesByKind.get("observation")?.size).toBe(2);
    expect(graph.hasEdge("note:observations/OBS-01.md", `tx:ethereum:${hash("02")}`)).toBe(true);
    // It names no transaction, and only one stands at its second.
    expect(graph.hasEdge("note:observations/OBS-02.md", `tx:ethereum:${hash("07")}`)).toBe(true);
    expect(graph.getNodeAttributes("note:statements/POST-01.md")).toMatchObject({
      label: "A tracker: it moved",
      statement: { time: "2026-12-02T13:00:00Z", by: "A tracker" },
    });
  });

  it("refuses a file that contradicts itself", () => {
    const off = synthetic();
    off.events.push(event("E8", "ethereum", "08", SOURCE, WALLET, "USDC", "2.0", "3"));
    expect(() => importFlowCase(off)).toThrow("E8: 2.0 USDC is not 3 base units");
    const stray = synthetic();
    stray.events.push(event("E9", "base", "09", SOURCE, WALLET, "USDC", "1", "1000000"));
    expect(() => importFlowCase(stray)).toThrow("is not one of the file's addresses on base");
    expect(() => importFlowCase({ case: {} })).toThrow();
  });

  it("writes one row an event, in the file's order", () => {
    const table = importFlowCase(synthetic()).find(({ path }) => path === FLOW_TABLE);
    expect(
      table?.content
        .split("\n")
        .slice(1, -1)
        .map((row) => row.split(",")[0]),
    ).toEqual(["E1", "E2", "E3", "E4", "E5", "E6", "E7"]);
  });

  it("keeps what the source says a transfer was, and where its transaction stands", () => {
    const flow = synthetic();
    Object.assign(flow.events[3] as object, {
      kind: "native_transfer",
      block: 12345678,
      transaction_index: 0,
      nonce: 12,
      status: "success",
    });
    // Another tracer's word for it is no kind the case model knows: the file still imports.
    Object.assign(flow.events[1] as object, { kind: "token_transfer" });
    const built = index(flow);
    expect(built.problems).toEqual([]);
    const by = new Map(transfers(built).map((edge) => [edge.tx, edge]));
    expect(by.get(hash("04"))).toMatchObject({
      event: "native_transfer",
      block: 12345678,
      txIndex: 0,
      nonce: 12,
    });
    expect(by.get(hash("02"))).not.toHaveProperty("event");
    expect(by.get(hash("02"))).not.toHaveProperty("block");
  });

  it("writes the same table as before for a file that says none of it", () => {
    const files = importFlowCase(synthetic());
    expect(files.find(({ path }) => path === FLOW_TABLE)?.content.split("\n")[0]).toBe(
      "event_id,chain,tx_hash,from_address,to_address,asset,units,decimals,amount,kind,block_time",
    );
    for (const { content } of files) expect(content).not.toMatch(/failed|balances|ledger/);
  });

  it("keeps a failed transaction on its sender's note, and never as money", () => {
    const flow = synthetic();
    Object.assign(flow.events[3] as object, { status: "failed", nonce: 7 });
    const files = importFlowCase(flow);
    const built = buildIndex(files);
    expect(built.problems).toEqual([]);
    expect(transfers(built).map(({ tx }) => tx)).not.toContain(hash("04"));
    expect(built.graph.hasNode(`tx:ethereum:${hash("04")}`)).toBe(false);
    expect(built.graph.getNodeAttributes(`wallet:ethereum:${WALLET}`)).toMatchObject({
      failed: [
        {
          to: OUT,
          asset: "ETH",
          amount: "0.25",
          time: "2026-12-02T00:00:00Z",
          tx: hash("04"),
          nonce: 7,
        },
      ],
    });
    for (const id of [`wallet:base:${WALLET}`, `wallet:ethereum:${OUT}`])
      expect(built.graph.getNodeAttributes(id)).not.toHaveProperty("failed");
    Object.assign(flow.events[3] as object, { status: "reverted" });
    expect(() => importFlowCase(flow)).toThrow();
  });

  it("keeps what a wallet is said to have held, on the chain it is said of", () => {
    const flow = synthetic();
    Object.assign(flow.nodes[2] as object, {
      complete_ledgers: [{ chain: "ethereum", asset: "ETH" }],
      balances: [
        { chain: "ethereum", asset: "ETH", amount: "0.50", timestamp_utc: "2026-12-01T00:00:00Z" },
      ],
    });
    const built = index(flow);
    expect(built.problems).toEqual([]);
    expect(built.graph.getNodeAttributes(`wallet:ethereum:${WALLET}`)).toMatchObject({
      ledgers: ["ETH"],
      balances: [{ asset: "ETH", amount: "0.50", time: "2026-12-01T00:00:00Z" }],
    });
    const elsewhere = built.graph.getNodeAttributes(`wallet:base:${WALLET}`);
    expect(elsewhere).not.toHaveProperty("ledgers");
    expect(elsewhere).not.toHaveProperty("balances");
  });
});
