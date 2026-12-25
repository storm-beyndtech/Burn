import { describe, expect, it, vi } from "vitest";
import { buildIndex, buildIndexFromSource, buildIndexSliced } from "../src/graph/index";
import { createIndexHost } from "../src/graph/index-host";
import { nodeId } from "../src/graph/types";
import { sha256Hex } from "../src/import/prepared-case-v2";
import { FixtureSource } from "../src/sources/FixtureSource";

const encoder = new (
  globalThis as unknown as { TextEncoder: new () => { encode(t: string): Uint8Array } }
).TextEncoder();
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
    content: `---\ntype: observation\nid: OBS-001\ntier: observed\n---\n# OBS-001\n\n> [!claim observed 0.9] [[WAL-001]] was funded. Receipts: [[${tx}]] [[missing-sig]]\n> ^clm-001\n\nSee [[notes/Funding]] and [[nowhere]].\n`,
  },
  { path: "notes/funding.md", content: "# Funding\n" },
  { path: "archive/notes/funding.md", content: "# Old funding\n\n[[OBS-001]]\n" },
  {
    path: "data/derived/transfers.csv",
    content: `signature,block_time,source,target,lamports,fee_payer\n${tx},2026-06-01T00:03:17Z,${loader},${desk},412083119207,${loader}\n`,
  },
];

/** A digest of the whole graph and of what each file added, so a mismatch doesn't print megabytes. */
const exported = (index: ReturnType<typeof buildIndex>) =>
  sha256Hex(
    encoder.encode(
      JSON.stringify([index.graph.export(), [...index.files]], (_, value) =>
        typeof value === "bigint" ? `${value}n` : value,
      ),
    ),
  );

describe("buildIndex", () => {
  const index = buildIndex(files);
  const edge = (from: string, to: string) =>
    index.graph.edges(from, to).map((key) => index.graph.getEdgeAttribute(key, "kind"));

  it("resolves links: records by id, notes by path or name, transactions by signature", () => {
    const claim = nodeId.claim("observations/OBS-001.md", "clm-001");
    expect(edge(claim, nodeId.note("entities/wallets/WAL-001.md"))).toEqual(["cites"]);
    expect(edge(claim, nodeId.tx("solana", tx))).toEqual(["cites"]);
    expect(edge(nodeId.note("observations/OBS-001.md"), nodeId.note("notes/funding.md"))).toEqual([
      "wikilink",
    ]);
    expect(edge(nodeId.note("archive/notes/funding.md"), nodeId.observation("OBS-001"))).toEqual([
      "wikilink",
    ]);
  });

  it("keeps links to nothing as unresolved placeholders, with where they were written", () => {
    expect([...(index.nodesByKind.get("unresolved") ?? [])].sort()).toEqual([
      "unresolved:missing-sig",
      "unresolved:nowhere",
    ]);
    expect(index.graph.getNodeAttributes("unresolved:nowhere")).toMatchObject({
      kind: "unresolved",
      target: "nowhere",
      sources: [{ file: "observations/OBS-001.md", line: 11, column: 27 }],
    });
  });

  it("merges a wallet seen in a note and a table, keeping the note's label and every sighting", () => {
    const wallet = index.graph.getNodeAttributes(nodeId.wallet("solana", desk));
    expect(wallet.label).toBe("WAL-001");
    expect(wallet.sources.map((source) => source.file)).toEqual([
      "entities/wallets/WAL-001.md",
      "data/derived/transfers.csv",
    ]);
  });

  it("groups nodes and edges by kind, and remembers what each file added", () => {
    expect(index.nodesByKind.get("tx")?.size).toBe(1);
    expect(index.edgesByKind.get("funds")?.size).toBe(1);
    // The loader paid its own transaction's fee: that is recorded too, wallet to transaction.
    expect(index.files.get("data/derived/transfers.csv")?.edges).toEqual([
      `funds:data/derived/transfers.csv:2`,
      `pays-fee-for:${tx}:${loader}`,
    ]);
  });

  it("keeps one role per transaction, role and wallet, from the note before the table", () => {
    const roles = buildIndex([
      ...files,
      {
        path: "entities/transactions/TX-009.md",
        content: `---\ntype: transaction\nsignature: ${tx}\nfee_payer: "[[WAL-001]]"\nsigners:\n  - "[[WAL-001]]"\n  - ${loader}\n---\n# TX-009\n`,
      },
      {
        path: "data/derived/more.csv",
        content: `signature,block_time,source,target,lamports,fee_payer\n${tx},2026-06-01T00:03:17Z,${loader},${desk},1,${desk}\n${tx},2026-06-01T00:03:17Z,${desk},${loader},2,${desk}\n`,
      },
    ]);
    const role = (kind: "pays-fee-for" | "signs") =>
      [...(roles.edgesByKind.get(kind) ?? [])].map((id) => {
        const edge = roles.graph.getEdgeAttributes(id);
        return [edge.from, edge.to, edge.source.file];
      });
    const wallet = (key: string) => nodeId.wallet("solana", key);
    const txNode = nodeId.tx("solana", tx);
    // The note names the desk (WAL-001) as payer, as more.csv does: one edge, from the note. The
    // first table names the loader: a different wallet, so its own edge.
    expect(role("pays-fee-for").sort()).toEqual(
      [
        [wallet(desk), txNode, "entities/transactions/TX-009.md"],
        [wallet(loader), txNode, "data/derived/transfers.csv"],
      ].sort(),
    );
    expect(role("signs").sort()).toEqual(
      [
        [wallet(desk), txNode, "entities/transactions/TX-009.md"],
        [wallet(loader), txNode, "entities/transactions/TX-009.md"],
      ].sort(),
    );
    // No role runs between wallets.
    for (const kind of ["pays-fee-for", "signs"] as const)
      for (const id of roles.edgesByKind.get(kind) ?? [])
        expect(roles.graph.target(id)).toBe(txNode);
  });

  it("gives the same graph whatever order the files come in", async () => {
    expect(await exported(buildIndex([...files].reverse()))).toBe(await exported(index));
  });
});

describe("buildIndexSliced and the worker host", () => {
  it("give exactly the graph buildIndex gives", async () => {
    const rows = Array.from(
      { length: 5_000 },
      (_, at) => `${tx},2026-06-01T00:03:17Z,${loader},${desk},${at},${loader}`,
    );
    const big = [
      ...files,
      {
        path: "data/derived/big.csv",
        content: `signature,block_time,source,target,lamports,fee_payer\n${rows.join("\n")}\n`,
      },
    ];
    const sliced = await buildIndexSliced(big, { sliceMs: 1 });
    expect(await exported(sliced)).toBe(await exported(buildIndex(big)));
    expect(sliced.graph.getEdgeAttribute("funds:data/derived/big.csv:5001", "source")).toEqual({
      file: "data/derived/big.csv",
      line: 5001,
      column: 110,
    });
  });

  it("build from a CaseSource", async () => {
    const source = new FixtureSource({
      files: Object.fromEntries(files.map((file) => [file.path, file.content])),
    });
    expect(await exported(await buildIndexFromSource(source))).toBe(
      await exported(buildIndex(files)),
    );
  });

  it("answers no message in a worker that only imports the package", async () => {
    const listening = vi.fn();
    vi.stubGlobal("WorkerGlobalScope", class {});
    vi.stubGlobal("addEventListener", listening);
    vi.resetModules();
    try {
      await import("../src");
      expect(listening).not.toHaveBeenCalled();
      await import("../src/graph/index.worker");
      expect(listening).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("answer a build request with counts, and keep the index", () => {
    const host = createIndexHost();
    const reply = host.handle({
      type: "build",
      files: files.map((file) => ({
        path: file.path,
        bytes: encoder.encode(file.content).buffer as ArrayBuffer,
      })),
    });
    expect(reply).toMatchObject({
      type: "built",
      revision: 1,
      nodes: host.index?.graph.order,
      edges: host.index?.graph.size,
    });
  });
});
