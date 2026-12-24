import { describe, expect, it } from "vitest";
import { extractFile } from "../src/graph/extract";
import { buildIndex, type CaseFile } from "../src/graph/index";
import { createQueryApi } from "../src/graph/query";
import { GraphEdge, GraphNode, nodeId } from "../src/graph/types";

// ADR-045: launch lists. Every key here is synthetic.

const desk = "EiSzonxXNpK622F4pKiWUjuUk3upJ8LsFYyydUqA5VQJ";
const loader = "GJdEHyna9U9Ha1dFvR31CPkffHiUjbXN7iyAGZnD8nYU";
const mint = "61A7i2ckXBphMFoadE6AsdkTP4WaZEtotnjsUgSBY3An";
const other = "5dfqSuC3vX2u3W1dpkeTAJ96SSsdJxu2EWZkVo8q8BaG";
const tx =
  "Y9b2JhE6JpEQqCBJMCfp2jqpQz8vRq8V1zSoqXUDAGxCaQac68D298WNLdsB1VibQoRHqx1ddDqWvPkcDCdoKgb";
const path = "data/derived/launches.json";
const list = (value: unknown) => JSON.stringify(value, null, 2);

const read = (content: string) => {
  const out = extractFile(path, content);
  for (const node of out.nodes) expect(GraphNode.safeParse(node).success, node.id).toBe(true);
  for (const edge of out.edges) expect(GraphEdge.safeParse(edge).success, edge.id).toBe(true);
  return out;
};
/** The file's text at a source position. */
const textAt = (content: string, { line, column }: { line: number; column: number }) =>
  content.split("\n")[line - 1]?.slice(column - 1) ?? "";

describe("extractLaunches", () => {
  it("makes a token and one observed launches edge from its creator, each at its own value", () => {
    const content = list([
      {
        id: "TOK-001",
        mint,
        creator: desk,
        created: "2026-06-01T00:03:17Z",
        slot: 5,
        signature: tx,
      },
    ]);
    const out = read(content);
    expect(out.problems).toEqual([]);
    expect(out.nodes.map((node) => [node.id, node.label])).toEqual([
      [nodeId.token("solana", mint), "TOK-001"],
      [nodeId.wallet("solana", desk), "EiSz…5VQJ"],
      [nodeId.tx("solana", tx), "Y9b2JhE6…cDCdoKgb"],
    ]);
    expect(out.edges).toEqual([
      expect.objectContaining({
        kind: "launches",
        from: nodeId.wallet("solana", desk),
        to: nodeId.token("solana", mint),
        role: "creator",
        tx,
        tier: "observed",
        confidence: 1,
        firstSeen: "2026-06-01T00:03:17Z",
      }),
    ]);
    const starts = [mint, desk, tx, desk];
    for (const [index, item] of [...out.nodes, ...out.edges].entries())
      expect(textAt(content, item.source).startsWith(`"${starts[index]}"`), item.id).toBe(true);
  });

  it("reads a list inside a scan, keeps `creator or fee payer` as such, and takes Unix time", () => {
    const out = read(
      list({
        scan: { note: 'a "quoted" [word] {here}', ok: true },
        result: { creations: [{ mint, creator_or_fee_payer: desk, block_time: 1780272197 }] },
      }),
    );
    expect(out.edges).toHaveLength(1);
    expect(out.edges[0]).toMatchObject({
      role: "creator-or-fee-payer",
      tx: null,
      firstSeen: "2026-06-01T00:03:17.000Z",
    });
    expect(out.nodes[0]?.label).toBe("61A7…Y3An");
  });

  it("reads a launch given only a day as some time that day", () => {
    const out = read(list([{ mint, creator: desk, created: "2026-06-01" }]));
    expect(out.edges[0]).toMatchObject({
      firstSeen: "2026-06-01T00:00:00+01:00",
      lastSeen: "2026-06-01T23:59:59.999Z",
    });
  });

  it("leaves a launch with no launch time undated, whatever other time its row has", () => {
    const out = read(list([{ mint, creator: desk, ff_time: "2026-06-01T00:00:00Z" }]));
    expect(out.edges[0]).toMatchObject({ firstSeen: null, lastSeen: null });
  });

  it("reports items it can't read, and never makes a creator of a word", () => {
    const out = read(
      list([
        { mint, creator: desk },
        { mint: other },
        { mint: other, creator: null },
        { creator: desk },
        { mint: "not-a-mint", creator: desk },
        { mint: other, creator: "unknown" },
        { mint: other, creator: desk, signature: "sig" },
        { mint, creator: desk },
        { mint, creator: loader },
      ]),
    );
    expect(out.edges).toHaveLength(1);
    expect(out.problems.map((problem) => problem.message)).toEqual([
      "launch names no creator",
      "launch names no creator",
      "launch names no mint",
      "mint is not a Solana address",
      "creator is not a Solana address or a record id",
      "not a Solana signature",
      "a second creator for a token this file already lists",
    ]);
  });

  it("reports a cut-off launch list, and ignores JSON that lists none", () => {
    expect(read(`[{"mint": "${mint}", "creator": "${desk}"`).problems).toEqual([
      { source: { file: path, line: 1, column: 1 }, message: "launch list is not valid JSON" },
    ]);
    // One object isn't a list, holders have no creator, and other broken JSON was never ours.
    for (const content of [
      list({ mint, creator: desk }),
      list([{ mint, holder: desk }]),
      "{ broken",
    ])
      expect(read(content)).toEqual({ nodes: [], edges: [], problems: [] });
  });

  it("gives the same positions in a minified file and one with a byte-order mark", () => {
    const content = `\uFEFF${JSON.stringify([
      { mint, creator: desk },
      { mint: other, creator: desk },
    ])}`;
    const out = read(content);
    expect(new Set(out.edges.map((edge) => edge.id)).size).toBe(2);
    for (const edge of out.edges)
      expect(textAt(content, edge.source).startsWith(`"${desk}"`)).toBe(true);
  });
});

describe("launches in the index", () => {
  const wallet: CaseFile = {
    path: "entities/wallets/WAL-005.md",
    content: `---\ntype: wallet\nid: WAL-005\naddress: ${desk}\n---\n# WAL-005\n`,
  };
  const at = (file: string, item: object): CaseFile => ({ path: file, content: list([item]) });

  it("resolve a creator given as a record id to that record's wallet", () => {
    for (const creator of ["WAL-005", "[[WAL-005]]"]) {
      const { graph } = buildIndex([wallet, at(path, { mint, creator })]);
      expect(graph.inNeighbors(nodeId.token("solana", mint))).toEqual([
        nodeId.wallet("solana", desk),
      ]);
    }
    const { graph } = buildIndex([at(path, { mint, creator: "WAL-005" })]);
    expect(graph.inNeighbors(nodeId.token("solana", mint))).toEqual(["unresolved:WAL-005"]);
  });

  it("are one edge when two files list the same launch, and two when they name two creators", () => {
    const launches = (files: CaseFile[]) => buildIndex(files).edgesByKind.get("launches")?.size;
    const first = at("data/a.json", { mint, creator: desk, signature: tx });
    expect(launches([first, at("data/b.json", { mint, creator: desk, signature: tx })])).toBe(1);
    expect(launches([first, at("data/b.json", { mint, creator: loader, signature: tx })])).toBe(2);
  });

  it("answer for their transaction and their time", () => {
    const index = buildIndex([
      at("data/a.json", { mint, creator: desk, signature: tx, created: "2026-06-01T00:03:17Z" }),
      at("data/b.json", { mint: other, creator: desk }),
    ]);
    const api = createQueryApi(index);
    expect(api.inTransaction(tx)).toEqual([`launches:data/a.json:${mint}`]);
    const june = { from: "2026-06-01T00:00:00Z", to: "2026-06-30T00:00:00Z" };
    const near = api.neighbours(nodeId.wallet("solana", desk), { timeWindow: june });
    expect(near.edges).toEqual([`launches:data/a.json:${mint}`]);
    expect(near.hidden.undated).toBe(1);
  });
});
