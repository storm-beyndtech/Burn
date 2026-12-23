import { describe, expect, it } from "vitest";
import {
  EdgeKind,
  GraphEdge,
  type GraphEdgeOf,
  GraphNode,
  NodeKind,
  nodeId,
} from "../src/graph/types";

const desk = "EiSzonxXNpK622F4pKiWUjuUk3upJ8LsFYyydUqA5VQJ";
const loader = "GJdEHyna9U9Ha1dFvR31CPkffHiUjbXN7iyAGZnD8nYU";
const tx =
  "Y9b2JhE6JpEQqCBJMCfp2jqpQz8vRq8V1zSoqXUDAGxCaQac68D298WNLdsB1VibQoRHqx1ddDqWvPkcDCdoKgb";
const source = { file: "data/derived/transfers.csv", line: 2, column: 1 };

const funds = {
  id: "funds:1",
  kind: "funds",
  from: nodeId.wallet("solana", loader),
  to: nodeId.wallet("solana", desk),
  confidence: 1,
  tier: "observed",
  firstSeen: "2026-06-01T00:03:17Z",
  lastSeen: "2026-06-01T00:03:17Z",
  source,
  amount: { chain: "solana", asset: "SOL", units: 412_083_119_207n, decimals: 9 },
  tx,
} satisfies GraphEdgeOf<"funds">;

const wikilink = {
  id: "wikilink:1",
  kind: "wikilink",
  from: nodeId.note("observations/OBS-001.md"),
  to: nodeId.unresolved("Unresolved lead 001"),
  confidence: 1,
  tier: "observed",
  firstSeen: null,
  lastSeen: null,
  source: { file: "observations/OBS-001.md", line: 12, column: 5 },
} satisfies GraphEdgeOf<"wikilink">;

describe("graph edge types", () => {
  it("accept an edge with tier, confidence, sightings and source", () => {
    expect(GraphEdge.parse(funds)).toEqual(funds);
    expect(GraphEdge.parse(wikilink)).toEqual(wikilink);
  });

  it("reject an edge without tier or confidence, at compile time and at run time", () => {
    const { tier: _tier, ...noTier } = wikilink;
    const { confidence: _confidence, ...noConfidence } = wikilink;
    // @ts-expect-error: every edge carries a tier
    const typedNoTier: GraphEdgeOf<"wikilink"> = noTier;
    // @ts-expect-error: every edge carries a confidence
    const typedNoConfidence: GraphEdgeOf<"wikilink"> = noConfidence;
    expect(GraphEdge.safeParse(typedNoTier).success).toBe(false);
    expect(GraphEdge.safeParse(typedNoConfidence).success).toBe(false);
  });

  it("reject a confidence outside 0 to 1, an unknown tier and a missing source", () => {
    expect(GraphEdge.safeParse({ ...wikilink, confidence: 1.2 }).success).toBe(false);
    expect(GraphEdge.safeParse({ ...wikilink, tier: "confirmed" }).success).toBe(false);
    const { source: _source, ...noSource } = wikilink;
    expect(GraphEdge.safeParse(noSource).success).toBe(false);
  });

  it("reject a last sighting before the first", () => {
    expect(GraphEdge.safeParse({ ...funds, lastSeen: "2026-05-31T00:00:00Z" }).success).toBe(false);
  });

  it("keep amounts as bigint base units with chain, asset and decimals", () => {
    expect(
      GraphEdge.safeParse({ ...funds, amount: { ...funds.amount, units: 412.08 } }).success,
    ).toBe(false);
    const { decimals: _decimals, ...noDecimals } = funds.amount;
    expect(GraphEdge.safeParse({ ...funds, amount: noDecimals }).success).toBe(false);
  });

  it("know exactly the edge kinds of ADR-019, ADR-031 and ADR-045", () => {
    expect(EdgeKind.options).toEqual([
      "wikilink",
      "funds",
      "pays-fee-for",
      "signs",
      "cosigns",
      "launches",
      "cites",
      "supports",
      "contradicts",
      "derived-from",
      "mentions",
    ]);
    expect(GraphEdge.safeParse({ ...wikilink, kind: "controlled_by" }).success).toBe(false);
  });
});

describe("graph node types", () => {
  it("know exactly the node kinds of ADR-019", () => {
    expect(NodeKind.options).toEqual([
      "note",
      "wallet",
      "token",
      "tx",
      "program",
      "observation",
      "hypothesis",
      "receipt",
      "claim",
      "unresolved",
    ]);
  });

  it("check addresses and signatures against the node kind", () => {
    const wallet = {
      id: nodeId.wallet("solana", desk),
      kind: "wallet",
      label: "WAL-002",
      source: { file: "entities/wallets/WAL-002.md", line: 4, column: 10 },
      chain: "solana",
      address: desk,
    };
    expect(GraphNode.parse(wallet)).toEqual(wallet);
    expect(GraphNode.safeParse({ ...wallet, address: tx }).success).toBe(false);
    expect(
      GraphNode.safeParse({ ...wallet, kind: "tx", id: nodeId.tx("solana", tx), signature: tx })
        .success,
    ).toBe(false); // a tx node has no address
  });

  it("make the same id for the same thing", () => {
    expect(nodeId.claim("observations/OBS-001.md", "clm-001")).toBe(
      "claim:observations/OBS-001.md#^clm-001",
    );
    expect(nodeId.wallet("solana", desk)).toBe(`wallet:solana:${desk}`);
  });
});
