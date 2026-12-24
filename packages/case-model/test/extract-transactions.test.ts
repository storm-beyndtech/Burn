import { describe, expect, it } from "vitest";
import { extractFile } from "../src/graph/extract";
import { createIncrementalIndex } from "../src/graph/incremental";
import { buildIndex } from "../src/graph/index";
import { GraphEdge, type GraphEdgeOf, GraphNode, nodeId } from "../src/graph/types";

// BW-07-21: transactions saved as the node answered them. The mainnet answers are the Rust
// writer's recorded case folder; every key written here is synthetic.
interface Fs {
  readFileSync(path: object, encoding: "utf8"): string;
  readdirSync(path: object): string[];
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: "node:fs"): Fs } }
).process.getBuiltinModule("node:fs");
const URLCtor = (globalThis as unknown as { URL: new (path: string, base: string) => object }).URL;
const recorded = (path: string) =>
  new URLCtor(
    `../../../crates/burn-core/tests/case-folder/${path}`,
    (import.meta as unknown as { url: string }).url,
  );

const desk = "EiSzonxXNpK622F4pKiWUjuUk3upJ8LsFYyydUqA5VQJ";
const loader = "GJdEHyna9U9Ha1dFvR31CPkffHiUjbXN7iyAGZnD8nYU";
const mint = "61A7i2ckXBphMFoadE6AsdkTP4WaZEtotnjsUgSBY3An";
const account = "5dfqSuC3vX2u3W1dpkeTAJ96SSsdJxu2EWZkVo8q8BaG";
const signature =
  "Y9b2JhE6JpEQqCBJMCfp2jqpQz8vRq8V1zSoqXUDAGxCaQac68D298WNLdsB1VibQoRHqx1ddDqWvPkcDCdoKgb";
const path = "data/rpc/answer.json";

const sol = (lamports: number, source = loader, destination = desk) => ({
  program: "system",
  parsed: { type: "transfer", info: { source, destination, lamports } },
});
const saved = (instructions: unknown[], meta: Record<string, unknown> = {}) => ({
  blockTime: 1_780_272_197,
  slot: 5,
  meta: { err: null, fee: 5000, preBalances: [1], postBalances: [1], ...meta },
  transaction: {
    signatures: [signature],
    message: {
      accountKeys: [
        { pubkey: loader, signer: true },
        { pubkey: desk, signer: false },
        { pubkey: account, signer: false },
      ],
      instructions,
    },
  },
});

const read = (value: unknown, at = path) => {
  const out = extractFile(at, typeof value === "string" ? value : JSON.stringify(value, null, 2));
  for (const node of out.nodes) expect(GraphNode.safeParse(node).success, node.id).toBe(true);
  for (const edge of out.edges) expect(GraphEdge.safeParse(edge).success, edge.id).toBe(true);
  return out;
};
const funds = (out: ReturnType<typeof read>) =>
  out.edges.filter((edge): edge is GraphEdgeOf<"funds"> => edge.kind === "funds");

describe("extractTransactions", () => {
  it("gives what the Rust writer put in its tables, at the same positions", () => {
    const answers = fs
      .readdirSync(recorded("receipts/"))
      .filter((name) => name.endsWith(".response.json"))
      .map((name) => fs.readFileSync(recorded(`receipts/${name}`), "utf8"))
      .filter((content) => content.includes('"preBalances"'));
    expect(answers.length).toBeGreaterThan(0);
    let transfers = 0;
    let failed = 0;
    for (const content of answers) {
      const out = read(content);
      const tx = out.nodes.find((node) => node.kind === "tx");
      if (tx?.kind !== "tx") {
        // The recorded one that failed: the writer made no table for it.
        expect(out.problems.map(({ message }) => message)).toEqual([
          "failed transaction: no funds moved",
        ]);
        failed++;
        continue;
      }
      const [header = "", ...rows] = fs
        .readFileSync(recorded(`transfers/${tx.signature}.csv`), "utf8")
        .trim()
        .split("\n");
      const names = header.split(",");
      const table = rows.map((row) => {
        const cells = row.split(",");
        const cell = (name: string) => cells[names.indexOf(name)] ?? "";
        return {
          at: cell("instruction"),
          from: nodeId.wallet("solana", cell("from_address")),
          to: nodeId.wallet("solana", cell("to_address")),
          asset: cell("token_address") || "SOL",
          units: cell("lamports") || cell("units"),
          time: Date.parse(cell("block_time")),
        };
      });
      expect(
        funds(out).map((edge) => ({
          at: edge.position,
          from: edge.from,
          to: edge.to,
          asset: edge.amount.asset,
          units: `${edge.amount.units}`,
          time: Date.parse(edge.firstSeen ?? ""),
        })),
      ).toEqual(table);
      expect(out.edges.find((edge) => edge.kind === "pays-fee-for")?.from).toBe(
        nodeId.wallet("solana", rows[0]?.split(",")[names.indexOf("fee_payer")] ?? ""),
      );
      transfers += table.length;
    }
    expect(transfers).toBeGreaterThan(3);
    expect(failed).toBe(1);
  });

  it("makes the transaction, its fee payer and signer, and each transfer where it happened", () => {
    const content = JSON.stringify(
      saved([sol(2_000_000_000), { program: "other", data: "x" }], {
        innerInstructions: [{ index: 1, instructions: [{ data: "x" }, sol(7, desk, loader)] }],
      }),
      null,
      2,
    );
    const out = read(content);
    expect(out.problems).toEqual([]);
    expect(out.edges.map((edge) => [edge.kind, edge.from, edge.to])).toEqual([
      ["pays-fee-for", nodeId.wallet("solana", loader), nodeId.tx("solana", signature)],
      ["signs", nodeId.wallet("solana", loader), nodeId.tx("solana", signature)],
      ["funds", nodeId.wallet("solana", loader), nodeId.wallet("solana", desk)],
      ["funds", nodeId.wallet("solana", desk), nodeId.wallet("solana", loader)],
    ]);
    expect(funds(out).map(({ position, amount }) => [position, amount.units])).toEqual([
      ["0", 2_000_000_000n],
      ["1.1", 7n],
    ]);
    expect(out.edges[0]?.firstSeen).toBe("2026-06-01T00:03:17.000Z");
    const { line, column } = out.edges[0]?.source ?? { line: 0, column: 0 };
    expect(content.split("\n")[line - 1]?.slice(column - 1)).toMatch(`"${signature}"`);
  });

  it("runs a token transfer between the accounts' owners, in the token's own units", () => {
    const transfer = {
      program: "spl-token",
      parsed: { type: "transfer", info: { source: account, destination: desk, amount: "1500" } },
    };
    const balance = (owner?: string) => ({
      accountIndex: 2,
      mint,
      ...(owner && { owner }),
      uiTokenAmount: { decimals: 6 },
    });
    const [known] = funds(read(saved([transfer], { preTokenBalances: [balance(loader)] })));
    expect(known).toMatchObject({
      from: nodeId.wallet("solana", loader),
      amount: { asset: mint, units: 1500n, decimals: 6 },
    });
    const [unnamed] = funds(read(saved([transfer], { preTokenBalances: [balance()] })));
    expect(unnamed?.from).toBe(nodeId.wallet("solana", account));
    const out = read(saved([transfer]));
    expect(funds(out)).toEqual([]);
    expect(out.problems[0]?.message).toMatch(/token or its decimals are unknown/);
  });

  it("reads an answer in its result, in a list or an object, and a line of .jsonl", () => {
    const one = saved([sol(5)]);
    for (const value of [one, { jsonrpc: "2.0", id: 1, result: one }, [null, one], { a: [one] }])
      expect(funds(read(value))).toHaveLength(1);
    const lines = read(`{"note":1}\n\n${JSON.stringify({ result: one })}\n`, "data/rpc/a.jsonl");
    expect(funds(lines)).toHaveLength(1);
    expect(lines.edges[0]?.source.line).toBe(3);
    // The same answer twice in a file is one transaction.
    expect(funds(read([one, one]))).toHaveLength(1);
  });

  it("reports what it can't read, and guesses nothing", () => {
    const said = (value: unknown) => {
      const out = read(value);
      expect(out.edges).toEqual([]);
      return out.problems.map((problem) => problem.message);
    };
    expect(said(saved([sol(5)], { err: { InstructionError: [0, "x"] } }))).toEqual([
      "failed transaction: no funds moved",
    ]);
    const undecoded = saved([sol(5)]);
    undecoded.transaction.message.accountKeys = [loader, desk] as never;
    expect(said(undecoded)[0]).toMatch(/isn't decoded/);
    expect(said({ ...undecoded, transaction: ["AbC=", "base64"] })[0]).toMatch(/isn't decoded/);
    expect(said('{"preBalances": [], "transaction": ')).toEqual(["not valid JSON"]);

    const huge = read(
      JSON.stringify(saved([sol(5)])).replace('"lamports":5', '"lamports":9007199254740993'),
    );
    expect(funds(huge)).toEqual([]);
    expect(huge.problems[0]?.message).toMatch(/isn't a whole number JSON keeps exact/);
    const undated = read({ ...saved([sol(5)]), blockTime: null });
    expect(funds(undated)[0]?.firstSeen).toBeNull();
  });

  it("is one transfer with a table's row for it, and leaves Burn's own receipts to their table", () => {
    const answer = JSON.stringify(saved([sol(5)]));
    const table = `signature,block_time,from_address,to_address,lamports\n${signature},2026-06-01T00:03:17Z,${loader},${desk},5\n`;
    const files = [
      { path, content: answer },
      { path: "data/transfers.csv", content: table },
    ];
    const moved = (index: ReturnType<typeof buildIndex>) =>
      index.graph.filterEdges((_, edge) => edge.kind === "funds");
    const index = buildIndex(files);
    const [only, ...rest] = moved(index);
    expect(rest).toEqual([]);
    expect(index.graph.getEdgeAttributes(only)).toMatchObject({
      identity: "exact",
      sightings: [{ file: "data/rpc/answer.json" }, { file: "data/transfers.csv" }],
    });

    const incremental = createIncrementalIndex([files[1] as (typeof files)[number]]);
    incremental.apply([{ type: "added", path, content: answer }]);
    expect(incremental.index.graph.export().edges).toEqual(
      expect.arrayContaining(index.graph.export().edges),
    );
    expect(incremental.index.graph.size).toBe(index.graph.size);

    const receipt = `receipts/${"a".repeat(64)}.response.json`;
    expect(extractFile(receipt, answer).edges).toEqual([]);
  });
});
