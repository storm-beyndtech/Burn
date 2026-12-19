import { describe, expect, it } from "vitest";
import { buildIndexFromSource } from "../src/graph/index";
import { sha256Hex } from "../src/import/prepared-case-v2";
import { Receipt } from "../src/schema/receipt";
import { FixtureSource } from "../src/sources/FixtureSource";

// The case folder the Rust writer produced from recorded mainnet reads (BW-05-06, ADR-042).
// `crates/burn-core/tests/schema_conformance.rs` proves the writer reproduces it byte for byte.
interface Fs {
  readFileSync(path: object): Uint8Array;
  readdirSync(path: object, options: { recursive: true }): string[];
  statSync(path: object): { isFile(): boolean };
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: "node:fs"): Fs } }
).process.getBuiltinModule("node:fs");
const URLCtor = (globalThis as unknown as { URL: new (path: string, base: string) => object }).URL;
const root = new URLCtor(
  "../../../crates/burn-core/tests/case-folder/",
  (import.meta as unknown as { url: string }).url,
);

function loadFolder(): FixtureSource {
  const files: Record<string, Uint8Array> = {};
  for (const name of fs.readdirSync(root, { recursive: true })) {
    const path = name.replaceAll("\\", "/");
    const url = new URLCtor(path, `${root}`);
    if (fs.statSync(url).isFile()) files[path] = fs.readFileSync(url);
  }
  return new FixtureSource({ files });
}

const text = (bytes: Uint8Array) =>
  new (
    globalThis as unknown as { TextDecoder: new () => { decode(b: Uint8Array): string } }
  ).TextDecoder().decode(bytes);

const SOL_TRANSFER =
  "5Hfwije2fm1TtUPM3YJ2nokwYEXJFeSz1AjNAB2QSsxt9McjpcAUuCNQ8fPbGJHjxWiDnh7Kn6H3GUjsa9rbH9cv";
const SWAP =
  "3fHMH7DkvQoZA5FVgYy6rW78keehwcZmna8N4D9MrE37xRspL83CFXnb8oBik9Gh2xkK8jYSDEcYNWzSTFVawbHW";

describe("a case folder the Rust writer produced", () => {
  it("loads through FixtureSource", async () => {
    const source = loadFolder();
    const paths = (await source.list()).filter((e) => e.kind === "file").map((e) => e.path);
    expect(paths.filter((p) => p.startsWith("receipts/"))).toHaveLength(12);
    expect(paths).toContain(`transfers/${SOL_TRANSFER}.csv`);
    expect(paths).toContain(`transfers/${SWAP}.csv`);
  });

  it("holds receipts zod accepts, each beside its exact response bytes", async () => {
    const source = loadFolder();
    const entries = (await source.list()).filter(
      (e) => e.kind === "file" && /^receipts\/[0-9a-f]{64}\.json$/.test(e.path),
    );
    expect(entries).toHaveLength(6);
    for (const { path } of entries) {
      const receipt = Receipt.parse(JSON.parse(text(await source.read(path))));
      const digest = path.slice("receipts/".length, -".json".length);
      expect(receipt.digest).toBe(`sha256:${digest}`);
      const response = await source.read(`receipts/${digest}.response.json`);
      expect(receipt.rawDigest).toBe(`sha256:${await sha256Hex(response)}`);
    }
  });

  it("puts the fetched SOL transfers into the knowledge graph, and reports token rows", async () => {
    const index = await buildIndexFromSource(loadFolder());
    // The ping wallet's self-transfer and the swap's three SOL legs, its zero-lamport
    // self-transfer included.
    const funds = [...(index.edgesByKind.get("funds") ?? [])];
    expect(funds.length).toBe(4);
    expect(funds.every((id) => id.startsWith("funds:transfers/"))).toBe(true);
    // The writer states each transfer's instruction and network, so each is exact (ADR-032).
    for (const id of funds) {
      const edge = index.graph.getEdgeAttributes(id);
      if (edge.kind !== "funds") throw new Error(id);
      expect([edge.identity, edge.network], id).toEqual(["exact", "mainnet-beta"]);
      expect(edge.transfer, id).toMatch(/^solana:mainnet-beta:\w+:\d+(\.\d+)?$/);
    }
    // Token rows carry base units, which ADR-031 doesn't read yet: reported, never guessed.
    const tokenProblems = index.problems.filter((p) => p.source.file.startsWith("transfers/"));
    expect(tokenProblems.map((p) => [p.source.file, p.source.line, p.message])).toEqual(
      [3, 4, 5, 6, 8, 9].map((line) => [
        `transfers/${SWAP}.csv`,
        line,
        "transfer amount is not stated",
      ]),
    );
    // Receipt files are evidence for verification, not graph input: nothing about them is read
    // or reported.
    expect(index.problems.filter((p) => p.source.file.startsWith("receipts/"))).toEqual([]);
  });
});
