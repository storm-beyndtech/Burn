import { describe, expect, it } from "vitest";
import {
  Amount,
  buildIndex,
  type CaseFile,
  type CaseIndex,
  createIncrementalIndex,
  Entity,
  EvmAddress,
  EvmTxHash,
  extractNote,
  extractTransfers,
  GraphEdge,
  type GraphEdgeOf,
  GraphNode,
  nodeId,
  Receipt,
  readChain,
  transferDiagnostics,
} from "../src";

// Cases on EVM chains (ADR-046). Every key here is synthetic.
const A = `0x${"a1".repeat(20)}`;
const B = `0x${"b2".repeat(20)}`;
const TOKEN = `0x${"70".repeat(20)}`;
const TX = `0x${"0d".repeat(32)}`;
const TX2 = `0x${"0e".repeat(32)}`;
/** As a checksum writes it: letters in either case. */
const mixed = (key: string) =>
  `0x${key.slice(2).replace(/[a-f]/g, (letter, at) => (at % 4 ? letter : letter.toUpperCase()))}`;

const HEADER =
  "chain,tx_hash,from_address,to_address,asset,units,decimals,amount,kind,block_time,instruction";
const row = (cells: Partial<Record<string, string>> = {}) => {
  const all: Record<string, string> = {
    chain: "base",
    tx_hash: TX,
    from_address: A,
    to_address: B,
    asset: "USDC",
    units: "1250000",
    decimals: "6",
    amount: "1.25",
    kind: "transfer",
    block_time: "2026-12-25T07:46:04Z",
    instruction: "",
    ...(cells as Record<string, string>),
  };
  return HEADER.split(",")
    .map((name) => all[name])
    .join(",");
};
const table = (...rows: string[]) => `${[HEADER, ...rows].join("\n")}\n`;
const read = (...rows: string[]) => extractTransfers("transfers/trace.csv", table(...rows));
const funds = (edges: readonly GraphEdge[]) =>
  edges.filter((edge): edge is GraphEdgeOf<"funds"> => edge.kind === "funds");

/** The index both ways: built in one go, and updated file by file from nothing. */
function bothWays(files: CaseFile[]): CaseIndex {
  const full = buildIndex(files);
  const incremental = createIncrementalIndex([]);
  for (const file of files) incremental.apply([{ type: "added", ...file }]);
  const plain = ({ graph }: CaseIndex) => ({
    nodes: graph.mapNodes((_, node) => node).sort((a, b) => (a.id < b.id ? -1 : 1)),
    edges: graph.mapEdges((_, edge) => edge).sort((a, b) => (a.id < b.id ? -1 : 1)),
  });
  expect(plain(incremental.index)).toEqual(plain(full));
  return full;
}

describe("EVM keys and amounts", () => {
  it("reads an address and a hash in any case and keeps them lowercase", () => {
    expect(EvmAddress.parse(mixed(A))).toBe(A);
    expect(EvmTxHash.parse(mixed(TX))).toBe(TX);
    for (const wrong of [A.slice(0, -1), `${A}0`, A.slice(2), `0x${"g".repeat(40)}`, TX])
      expect(EvmAddress.safeParse(wrong).success, wrong).toBe(false);
    expect(EvmTxHash.safeParse(A).success).toBe(false);
  });

  it("names a chain by its name or its CAIP-2 id, and no other", () => {
    expect(["Ethereum", "eip155:1", "eip155:8453", "optimism", "eip155:10"].map(readChain)).toEqual(
      ["ethereum", "ethereum", "base", "optimism", "optimism"],
    );
    expect(readChain("eip155:56")).toBeUndefined();
  });

  it("holds each chain to its own keys", () => {
    const solana = "EiSzonxXNpK622F4pKiWUjuUk3upJ8LsFYyydUqA5VQJ";
    const entity = (chain: string, address: string) =>
      Entity.safeParse({ id: "E", kind: "wallet", chain, address }).success;
    expect([entity("base", A), entity("solana", solana)]).toEqual([true, true]);
    expect([entity("base", solana), entity("solana", A)]).toEqual([false, false]);
    const source = { file: "a.csv", line: 1, column: 1 };
    const node = { id: "x", kind: "wallet", label: "x", source };
    expect(GraphNode.safeParse({ ...node, chain: "optimism", address: A }).success).toBe(true);
    expect(GraphNode.safeParse({ ...node, chain: "optimism", address: solana }).success).toBe(
      false,
    );
    expect(Amount.safeParse({ chain: "ethereum", asset: "ETH", units: 1n }).success).toBe(true);
    expect(Amount.safeParse({ chain: "solana", asset: "USDC", units: 1n }).success).toBe(false);
  });

  it("takes no receipt from a chain Burn has no adapter for", () => {
    expect(Receipt.shape.chain.safeParse("solana").success).toBe(true);
    expect(Receipt.shape.chain.safeParse("base").success).toBe(false);
  });
});

describe("EVM transfer tables", () => {
  it("reads a row as an exact transfer with its transaction", () => {
    const out = read(row({ from_address: mixed(A), tx_hash: mixed(TX) }));
    expect(out.problems).toEqual([]);
    for (const node of out.nodes) expect(GraphNode.parse(node)).toEqual(node);
    for (const edge of out.edges) expect(GraphEdge.parse(edge)).toEqual(edge);
    expect(out.nodes.map(({ id }) => id)).toEqual([
      `tx:base:${TX}`,
      `wallet:base:${A}`,
      `wallet:base:${B}`,
    ]);
    expect(funds(out.edges)[0]).toMatchObject({
      from: `wallet:base:${A}`,
      to: `wallet:base:${B}`,
      amount: { chain: "base", asset: "USDC", units: 1_250_000n, decimals: 6 },
      tx: TX,
      tier: "observed",
      firstSeen: "2026-12-25T07:46:04Z",
    });
  });

  it("keeps amounts past a float's reach whole, and a contract apart from its ticker", () => {
    const [eth, token] = funds(
      read(
        row({ chain: "eip155:1", asset: "ETH", units: "680232621930115700000", decimals: "18" }),
        row({ asset: mixed(TOKEN) }),
      ).edges,
    );
    expect(eth?.amount).toMatchObject({ chain: "ethereum", units: 680_232_621_930_115_700_000n });
    expect(token?.amount.asset).toBe(TOKEN);
  });

  it("keeps a figure with no decimals as written, and marks it", () => {
    const [shown] = funds(read(row({ asset: "TAOT", units: "", decimals: "", amount: "5" })).edges);
    expect(shown?.amount).toEqual({
      chain: "base",
      asset: "TAOT",
      units: 5n,
      decimals: 0,
      displayed: true,
    });
  });

  it("marks dust, and only what the table calls dust", () => {
    const [dust, money] = funds(read(row({ kind: "dust", units: "0" }), row()).edges);
    expect([dust?.dust, money?.dust]).toEqual([true, undefined]);
  });

  it("reports what it can't read, with its place, and reads the rest", () => {
    const out = read(
      row({ chain: "polygon" }),
      row({ from_address: "0xabc" }),
      row({ tx_hash: A }),
      row({ units: "1.5" }),
      row({ decimals: "" }),
      row({ kind: "approve" }),
      row({ units: "", decimals: "", amount: "" }),
      row(),
    );
    expect(out.problems.map(({ source, message }) => [source.line, message])).toEqual([
      [2, "chain not read: polygon"],
      [3, "not an EVM address"],
      [4, "not an EVM transaction hash"],
      [5, "units must be a whole number of base units"],
      [6, "the asset's decimals are not stated"],
      [7, "row kind not read: approve"],
      [8, "transfer amount is not stated"],
    ]);
    expect(funds(out.edges)).toHaveLength(1);
  });

  it("reads what a transfer was and where it stands, and keeps the money when it can't", () => {
    const header = `${HEADER},event_kind,block_number,transaction_index,nonce`;
    const { edges, problems } = extractTransfers(
      "transfers/trace.csv",
      `${header}\n${row()},unwrap,12345678,4,0\n${row({ tx_hash: TX2 })},gift,0x1,-1,\n`,
    );
    const [whole, partial] = funds(edges);
    expect(whole).toMatchObject({ event: "unwrap", block: 12345678, txIndex: 4, nonce: 0 });
    for (const edge of edges) expect(GraphEdge.parse(edge)).toEqual(edge);
    expect(partial).toMatchObject({ tx: TX2 });
    for (const field of ["event", "block", "txIndex", "nonce"])
      expect(partial).not.toHaveProperty(field);
    expect(problems.map(({ source, message }) => [source.line, message])).toEqual([
      [3, "event kind not read: gift"],
      [3, "block_number must be a whole number"],
      [3, "transaction_index must be a whole number"],
    ]);
  });

  it("reads what a note says a wallet held, and reports what isn't a balance", () => {
    const index = bothWays([
      {
        path: "wallets/one.md",
        content: `---\ntype: wallet\nid: One\nchain: base\naddress: "${A}"\nledger_complete: ["ETH", "${mixed(TOKEN)}"]\nbalances: ["1.50 ETH at 2026-12-25T07:00:00Z", "a lot of ETH"]\nfailed_transfers: ["2 ETH to ${mixed(B)} at 2026-12-25T08:00:00Z in ${TX}", "2 ETH to nobody"]\n---\n`,
      },
    ]);
    expect(index.graph.getNodeAttributes(`wallet:base:${A}`)).toMatchObject({
      ledgers: ["ETH", TOKEN],
      balances: [{ asset: "ETH", amount: "1.50", time: "2026-12-25T07:00:00Z" }],
      failed: [{ to: B, asset: "ETH", amount: "2", time: "2026-12-25T08:00:00Z", tx: TX }],
    });
    expect(index.graph.hasNode(`tx:base:${TX}`)).toBe(false);
    expect(index.problems.map(({ message }) => message)).toEqual([
      "not a balance (<amount> <asset> at <time>): a lot of ETH",
      "not a failed transfer (<amount> <asset> to <address> at <time> in <tx>): 2 ETH to nobody",
    ]);
  });

  it("keeps a row with no hash as reported", () => {
    expect(funds(read(row({ tx_hash: "" })).edges)[0]?.tx).toBeNull();
  });
});

describe("one address on several chains", () => {
  const note = (chain: string, id: string, extra = "") => ({
    path: `wallets/${chain}.md`,
    content: `---\ntype: wallet\nid: ${id}\nchain: ${chain}\naddress: "${mixed(A)}"\n${extra}---\n`,
  });
  const files: CaseFile[] = [
    note("base", "W-1", 'map_part: "Cluster wallet"\nmap_stage: 1\n'),
    note("ethereum", "W-2"),
    {
      path: "transfers/trace.csv",
      content: table(row(), row({ chain: "ethereum", tx_hash: TX2 })),
    },
  ];

  it("is a wallet on each, with its own name and its own transfers", () => {
    const { graph } = bothWays(files);
    expect(graph.getNodeAttributes(nodeId.wallet("base", A))).toMatchObject({
      label: "W-1",
      part: "Cluster wallet",
      stage: 1,
    });
    expect(graph.getNodeAttributes(nodeId.wallet("ethereum", A)).label).toBe("W-2");
    expect(graph.outEdges(nodeId.wallet("base", A))).toHaveLength(1);
    expect(graph.outEdges(nodeId.wallet("ethereum", A))).toHaveLength(1);
  });

  it("is named by no bare address, and by the chain in front of it", () => {
    const says = (target: string) => ({
      path: "notes/lead.md",
      content: `See [[${target}]].\n`,
    });
    const linked = (index: CaseIndex) => index.graph.outNeighbors("note:notes/lead.md");
    expect(linked(bothWays([...files, says(A)]))).toEqual([`unresolved:${A}`]);
    expect(linked(bothWays([...files, says(`base:${mixed(A)}`)]))).toEqual([`wallet:base:${A}`]);
    // B's address is on both chains too; on one alone, the bare address is enough.
    const one = [{ path: "transfers/trace.csv", content: table(row()) }];
    expect(linked(bothWays([...one, says(mixed(B))]))).toEqual([`wallet:base:${B}`]);
    expect(linked(bothWays([...one, says(mixed(TX))]))).toEqual([`tx:base:${TX}`]);
  });

  it("is mentioned in plain text only when one chain has it, in any case", () => {
    const text = { path: "notes/lead.md", content: `It paid ${mixed(A)} twice.\n` };
    const mentioned = (index: CaseIndex) => index.graph.outNeighbors("note:notes/lead.md");
    expect(mentioned(bothWays([...files, text]))).toEqual([]);
    expect(
      mentioned(bothWays([{ path: "transfers/trace.csv", content: table(row()) }, text])),
    ).toEqual([`wallet:base:${A}`]);
  });

  it("asks a wallet note for its chain", () => {
    const out = extractNote("w.md", `---\naddress: "${A}"\n---\n`);
    expect(out.nodes).toHaveLength(1);
    expect(out.problems[0]?.message).toBe(`an EVM address needs the chain it is on: ${A}`);
  });

  it("keeps one hash on two chains as two transfers, and calls no EVM chain a mixed network", () => {
    const index = bothWays([
      { path: "a.csv", content: table(row(), row({ chain: "ethereum" })) },
      { path: "b.csv", content: table(row()) },
    ]);
    const kept = funds(index.graph.mapEdges((_, edge) => edge));
    expect(kept.map((edge) => edge.transfer?.split(":0x")[0]).sort()).toEqual([
      "base:unknown",
      "ethereum:unknown",
    ]);
    expect(kept.find((edge) => edge.amount.chain === "base")?.sightings).toHaveLength(2);
    expect(transferDiagnostics(index.graph).networks).toEqual([]);
  });
});

describe("statements", () => {
  it("are notes with who said it and when, never observations", () => {
    const out = extractNote(
      "statements/POST-01.md",
      '---\ntype: statement\nid: POST-01\nauthor: "A tracker"\ntimestamp: "2026-12-25T10:02:21Z"\n---\n# A tracker: something moved\n',
    );
    expect(out.nodes).toHaveLength(1);
    expect(GraphNode.parse(out.nodes[0])).toMatchObject({
      kind: "note",
      label: "A tracker: something moved",
      statement: { time: "2026-12-25T10:02:21Z", by: "A tracker" },
    });
  });

  it("say when they have no time or no author", () => {
    const [node] = extractNote("s.md", "---\ntype: statement\n---\n# Said\n").nodes;
    expect(node).toMatchObject({ statement: { time: null, by: null } });
  });
});

describe("a note's receipts field (ADR-046)", () => {
  const hash = `0x${"cd".repeat(32)}`;
  const files = [
    {
      path: "observations/OBS-01.md",
      content: `---\ntype: observation\nid: OBS-01\nreceipts: "[[${hash}]]"\n---\n# It moved\n`,
    },
  ];

  it("cites the transaction, and is a gap while the case doesn't hold it", () => {
    const cites = (index: ReturnType<typeof buildIndex>) =>
      index.graph
        .filterEdges((_, { kind }) => kind === "cites")
        .map((edge) => index.graph.extremities(edge));
    expect(cites(buildIndex(files))).toEqual([
      ["note:observations/OBS-01.md", `unresolved:${hash}`],
    ]);
    const row = `base,${hash.toUpperCase().replace("0X", "0x")},0x${"11".repeat(20)},0x${"22".repeat(20)},USDC,1,6,2026-12-01T00:00:00Z`;
    const table = {
      path: "transfers/trace.csv",
      content: `chain,tx_hash,from_address,to_address,asset,units,decimals,block_time\n${row}\n`,
    };
    expect(cites(buildIndex([...files, table]))).toEqual([
      ["note:observations/OBS-01.md", `tx:base:${hash}`],
    ]);
  });
});
