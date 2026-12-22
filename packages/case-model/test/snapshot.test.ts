import { describe, expect, it } from "vitest";
import { buildIndex } from "../src/graph/index";
import { restoreIndex, snapshotIndex } from "../src/graph/snapshot";
import { nodeId } from "../src/graph/types";

const clone = (globalThis as unknown as { structuredClone<T>(value: T): T }).structuredClone;

const desk = "EiSzonxXNpK622F4pKiWUjuUk3upJ8LsFYyydUqA5VQJ";
const loader = "GJdEHyna9U9Ha1dFvR31CPkffHiUjbXN7iyAGZnD8nYU";
const tx =
  "Y9b2JhE6JpEQqCBJMCfp2jqpQz8vRq8V1zSoqXUDAGxCaQac68D298WNLdsB1VibQoRHqx1ddDqWvPkcDCdoKgb";

const files = [
  {
    path: "entities/wallets/WAL-001.md",
    content: `---\ntype: wallet\nid: WAL-001\naddress: ${desk}\n---\n# WAL-001\n`,
  },
  {
    path: "observations/OBS-001.md",
    content: `---\ntype: observation\nid: OBS-001\ntier: observed\n---\n# OBS-001\n\n> [!claim observed 0.9] [[WAL-001]] was funded. Receipts: [[${tx}]]\n> ^clm-001\n\nSee [[nowhere]].\n`,
  },
  {
    path: "hypotheses/HYP-001.md",
    content: "---\ntype: hypothesis\nid: HYP-001\nstatus: maybe\n---\n# HYP-001\n",
  },
  {
    path: "data/derived/transfers.csv",
    content: `signature,block_time,source,target,lamports,fee_payer\n${tx},2026-06-01T00:03:17Z,${loader},${desk},412083119207,${loader}\n`,
  },
];

/** Everything the index holds, as plain data with sorted lookups, for comparing two indexes. */
const contents = (index: ReturnType<typeof buildIndex>) => ({
  graph: index.graph.export(),
  options: index.graph.type,
  nodesByKind: [...index.nodesByKind].map(([kind, ids]) => [kind, [...ids].sort()]),
  edgesByKind: [...index.edgesByKind].map(([kind, ids]) => [kind, [...ids].sort()]),
  files: [...index.files],
  problems: index.problems,
});

describe("index snapshots (BW-06-19)", () => {
  const index = buildIndex(files);

  it("survives a structured clone and restores the same index", () => {
    const restored = restoreIndex(clone(snapshotIndex(index)));
    expect(contents(restored)).toEqual(contents(index));
    expect(restored.graph.multi).toBe(true);
    expect(restored.graph.type).toBe("directed");
  });

  it("keeps the edge keys and the lookups that use them", () => {
    const restored = restoreIndex(clone(snapshotIndex(index)));
    const wallet = nodeId.note("entities/wallets/WAL-001.md");
    expect(restored.graph.hasNode(wallet)).toBe(true);
    for (const key of restored.edgesByKind.get("cites") ?? []) {
      expect(restored.graph.hasEdge(key)).toBe(true);
    }
    expect(restored.edgesByKind.get("cites")?.size).toBeGreaterThan(0);
  });

  it("carries the problems the case's files had", () => {
    expect(index.problems.length).toBeGreaterThan(0);
    expect(restoreIndex(clone(snapshotIndex(index))).problems).toEqual(index.problems);
  });

  it("is not changed by later edits to the index it was taken of", () => {
    const fresh = buildIndex(files);
    const snapshot = snapshotIndex(fresh);
    const before = JSON.stringify(snapshot, (_, value) =>
      typeof value === "bigint" ? `${value}n` : value,
    );
    fresh.graph.clear();
    fresh.nodesByKind.clear();
    fresh.files.clear();
    expect(
      JSON.stringify(snapshot, (_, value) => (typeof value === "bigint" ? `${value}n` : value)),
    ).toBe(before);
  });
});
