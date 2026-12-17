import { describe, expect, it } from "vitest";
import { extractFile, extractNote, extractTransfers } from "../src/graph/extract";
import { GraphEdge, GraphNode, nodeId } from "../src/graph/types";

const desk = "EiSzonxXNpK622F4pKiWUjuUk3upJ8LsFYyydUqA5VQJ";
const loader = "GJdEHyna9U9Ha1dFvR31CPkffHiUjbXN7iyAGZnD8nYU";
const payer = "5dfqSuC3vX2u3W1dpkeTAJ96SSsdJxu2EWZkVo8q8BaG";
const tx =
  "Y9b2JhE6JpEQqCBJMCfp2jqpQz8vRq8V1zSoqXUDAGxCaQac68D298WNLdsB1VibQoRHqx1ddDqWvPkcDCdoKgb";

const valid = (out: ReturnType<typeof extractFile>) => {
  for (const node of out.nodes) expect(GraphNode.safeParse(node).success, node.id).toBe(true);
  for (const edge of out.edges) expect(GraphEdge.safeParse(edge).success, edge.id).toBe(true);
};

describe("extractNote", () => {
  const observation = [
    "---",
    "type: observation",
    "id: OBS-010",
    "status: verified",
    "confidence: 0.32",
    'contradicts: ["OBS-009"]',
    'supports: ["HYP-001"]',
    "---",
    "",
    "# OBS-010: The desk is not one operator",
    "",
    "- [[INT-143]] (loader)",
    "",
    "> [!claim hypothesis 0.32] Contrary to [[OBS-009]], no common fee payer. Receipts: [[sig-a]]",
    "> ^clm-010",
  ].join("\n");

  it("makes the note, its record, its claim and its links, each with a file position", () => {
    const out = extractNote("observations/OBS-010.md", observation);
    valid(out);
    expect(out.problems).toEqual([]);
    expect(out.nodes.map((node) => node.id)).toEqual([
      "note:observations/OBS-010.md",
      "claim:observations/OBS-010.md#^clm-010",
      "observation:OBS-010",
    ]);
    const summary = out.edges.map((edge) => [
      edge.kind,
      edge.from,
      edge.to,
      edge.source.line,
      edge.source.column,
    ]);
    expect(summary).toEqual([
      ["wikilink", "note:observations/OBS-010.md", "claim:observations/OBS-010.md#^clm-010", 14, 3],
      ["cites", "claim:observations/OBS-010.md#^clm-010", "unresolved:OBS-009", 14, 40],
      ["cites", "claim:observations/OBS-010.md#^clm-010", "unresolved:sig-a", 14, 84],
      ["wikilink", "note:observations/OBS-010.md", "unresolved:INT-143", 12, 3],
      ["wikilink", "note:observations/OBS-010.md", "observation:OBS-010", 3, 5],
      ["supports", "observation:OBS-010", "unresolved:HYP-001", 7, 12],
      ["contradicts", "observation:OBS-010", "unresolved:OBS-009", 6, 15],
    ]);
    const cites = out.edges.filter((edge) => edge.kind === "cites");
    expect(cites.every((edge) => edge.tier === "hypothesis" && edge.confidence === 0.32)).toBe(
      true,
    );
    // The claim argues a hypothesis; the observation itself is observed, and so are its links.
    expect(out.edges.find((edge) => edge.kind === "contradicts")).toMatchObject({
      tier: "observed",
      confidence: 0.32,
    });
    expect(new Set(out.edges.map((edge) => edge.id)).size).toBe(out.edges.length);
  });

  it("points a hypothesis's evidence at the hypothesis", () => {
    const out = extractNote(
      "hypotheses/HYP-001.md",
      '---\ntype: hypothesis\nid: HYP-001\nstatus: open\nconfidence: 0.4\nsupports: ["OBS-001", "OBS-002"]\ncontradicts: ["OBS-010"]\n---\n# Common control of the desk\n',
    );
    valid(out);
    expect(out.nodes[1]).toMatchObject({
      id: "hypothesis:HYP-001",
      kind: "hypothesis",
      status: "open",
      label: "Common control of the desk",
    });
    expect(
      out.edges
        .filter((edge) => edge.kind !== "wikilink")
        .map((edge) => [edge.kind, edge.from, edge.to, edge.tier, edge.confidence]),
    ).toEqual([
      ["supports", "unresolved:OBS-001", "hypothesis:HYP-001", "hypothesis", 0.4],
      ["supports", "unresolved:OBS-002", "hypothesis:HYP-001", "hypothesis", 0.4],
      ["contradicts", "unresolved:OBS-010", "hypothesis:HYP-001", "hypothesis", 0.4],
    ]);
  });

  it("makes the wallet an entity note names, and reports an address it can't read", () => {
    const wallet = extractNote(
      "entities/wallets/WAL-002.md",
      `---\ntype: wallet\nid: WAL-002\naddress: ${desk}\n---\n# WAL-002\n`,
    );
    valid(wallet);
    expect(wallet.nodes[1]).toMatchObject({
      id: nodeId.wallet("solana", desk),
      label: "WAL-002",
      source: { line: 4, column: 10 },
    });
    const broken = extractNote("entities/wallets/WAL-003.md", "---\naddress: 0xabc\n---\n");
    expect(broken.problems).toEqual([
      {
        source: { file: "entities/wallets/WAL-003.md", line: 2, column: 10 },
        message: "not a Solana address: 0xabc",
      },
    ]);
  });

  it("labels a plain note by its heading, and reads one with no frontmatter", () => {
    const out = extractNote("notes/rtl.md", "# ملاحظات المحقق\n\n[[WAL-002]]\n");
    expect(out.nodes[0]).toMatchObject({ label: "ملاحظات المحقق" });
    expect(out.edges[0]).toMatchObject({
      to: "unresolved:WAL-002",
      source: { line: 3, column: 1 },
    });
  });
});

describe("extractTransfers", () => {
  const header = "signature,slot,block_time,source,target,kind,lamports,fee_payer";
  const rows = [
    `${tx},395000492,2026-06-01T00:03:17Z,${loader},${desk},transfer,412083119207,${payer}`,
    `${tx},395000492,2026-06-01T00:03:17Z,${loader},${payer},transfer,0,${payer}`,
    `${tx},395000492,2026-06-01T00:03:17Z,${desk},${loader},transfer,18446744073709551615,${desk}`,
    `bad,1,2026-06-01T00:03:17Z,${loader},${desk},transfer,5,${loader}`,
    `${tx},1,2026-06-01T00:03:17Z,${loader},${desk},transfer,1.5,${loader}`,
  ];

  it("makes one funds edge per row in exact lamports, and one pays-fee-for per transaction", () => {
    const out = extractTransfers("data/derived/transfers.csv", [header, ...rows].join("\n"));
    valid(out);
    const funds = out.edges.filter((edge) => edge.kind === "funds");
    expect(
      funds.map((edge) => [edge.source.line, edge.kind === "funds" ? edge.amount.units : null]),
    ).toEqual([
      [2, 412_083_119_207n],
      [3, 0n],
      [4, 18_446_744_073_709_551_615n],
    ]);
    expect(funds[0]).toMatchObject({
      tx,
      tier: "observed",
      confidence: 1,
      firstSeen: "2026-06-01T00:03:17Z",
    });
    // The payer pays for the transaction, not for the wallets that send in it: no edge between
    // wallets, and the row that names a second payer for the same transaction is reported.
    const paid = out.edges.filter((edge) => edge.kind === "pays-fee-for");
    expect(paid.map((edge) => [edge.from, edge.to, edge.source.line, edge.source.column])).toEqual([
      [
        nodeId.wallet("solana", payer),
        nodeId.tx("solana", tx),
        2,
        (rows[0] ?? "").lastIndexOf(payer) + 1,
      ],
    ]);
    expect(out.nodes.filter((node) => node.kind === "tx")).toHaveLength(1);
    expect(out.nodes.filter((node) => node.kind === "wallet")).toHaveLength(3);
  });

  it("reports rows it can't read instead of guessing", () => {
    const out = extractTransfers("t.csv", [header, ...rows].join("\n"));
    expect(out.problems.map((problem) => [problem.source.line, problem.message])).toEqual([
      [4, "transaction already has another fee payer"],
      [5, "not a Solana signature"],
      [6, "lamports must be a whole number"],
    ]);
  });

  it("reports a fee payer with no transaction to pay for", () => {
    const out = extractTransfers(
      "w.csv",
      `source,target,lamports,fee_payer\n${loader},${desk},5,${payer}\n`,
    );
    expect(out.edges.map((edge) => edge.kind)).toEqual(["funds"]);
    expect(out.problems.map((problem) => problem.message)).toEqual([
      "fee payer with no transaction to pay for",
    ]);
  });

  it("is only used for tables with transfer columns", () => {
    expect(extractFile("data/derived/entity_index.csv", "id,public_label,address\n").edges).toEqual(
      [],
    );
    expect(extractFile("data/derived/t.csv", `${header}\n${rows[0]}`).edges).toHaveLength(2);
    expect(extractFile("data/derived/hub.json", "{}").nodes).toEqual([]);
  });
});
