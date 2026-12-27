import { buildIndex, type GraphEdge } from "@burn/case-model";
import { describe, expect, it, vi } from "vitest";
import { flowOf } from "./money";

// money.ts takes only a type from viz, so nothing here needs WebGL.
vi.mock("@burn/viz", () => ({}));

const A = "GeUnfVQFsKLTJ7wbVGXhTnpTNd6RAsPzzPhy3qzca1F3";
const B = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU";
const C = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const signature = (n: number) =>
  `${"5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQU"}${n}`;
const index = buildIndex([
  {
    path: "transfers/one.csv",
    content: [
      "signature,block_time,from_address,to_address,lamports",
      `${signature(1)},2026-06-01T00:00:00Z,${B},${A},5000`,
      `${signature(2)},2026-06-01T00:01:00Z,${C},${A},4000`,
      `${signature(3)},2026-06-01T00:02:00Z,${C},${A},3000`,
      "",
    ].join("\n"),
  },
  { path: "wallets/WAL-002.md", content: `---\nid: WAL-002\naddress: ${B}\n---\n# WAL-002\n` },
]);
const edges = index.graph
  .inEdges(`wallet:solana:${A}`)
  .map((edge) => index.graph.getEdgeAttributes(edge))
  .filter((edge) => edge.kind === "funds");
type Funds = Extract<GraphEdge, { kind: "funds" }>;
const change = (n: number, by: Partial<Funds>) =>
  edges.map((edge, at) => (at === n ? ({ ...edge, ...by } as GraphEdge) : edge));
const flow = (of: readonly GraphEdge[]) => flowOf(index, of, "from", new Map());

describe("flowOf", () => {
  it("adds up exactly, and puts who moved the most first", () => {
    expect(flow(edges)).toMatchObject({
      transfers: 3,
      total: { units: 12_000n, decimals: 9, symbol: "SOL" },
      others: 0,
      uncertain: 0,
      parties: [
        { name: C, address: true, transfers: 2, total: { units: 7000n } },
        { name: "WAL-002", address: false, transfers: 1, total: { units: 5000n } },
      ],
    });
  });

  it("never adds up a transfer two files disagree on, and counts it out loud", () => {
    const found = flow(change(0, { identity: "conflict" }));

    expect(found).toMatchObject({ transfers: 3, uncertain: 1 });
    expect(found.total?.units).toBe(12_000n - (edges[0] as Funds).amount.units);
  });

  it("never adds one asset to another", () => {
    const amount = { ...(edges[0] as Funds).amount, asset: "MintAAAA", units: 900n };
    const found = flow(change(0, { amount }));

    expect(found.others).toBe(1);
    expect(found.total).toMatchObject({
      symbol: "SOL",
      units: 12_000n - (edges[0] as Funds).amount.units,
    });
  });

  it("has nothing to say of no transfers", () => {
    expect(flow([])).toEqual({ transfers: 0, total: null, others: 0, uncertain: 0, parties: [] });
  });
});
