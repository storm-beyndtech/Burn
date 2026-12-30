import { describe, expect, it } from "vitest";
import {
  applyCaseChanges,
  buildIndex,
  buildIndexFromSource,
  createIncrementalIndex,
  createIndexHost,
  evidenceQuery,
  FixtureSource,
  nodeId,
  sha256Hex,
  WindowBlock,
  WindowSummary,
  windowCoverage,
} from "../src";

// BW-05-19: windows in the case model (ADR-053), on the window the Rust writer produced
// (`crates/burn-core/tests/window.rs` proves the writer reproduces it byte for byte).
interface Fs {
  readFileSync(path: object): Uint8Array<ArrayBuffer>;
  readdirSync(path: object, options: { recursive: true }): string[];
  statSync(path: object): { isFile(): boolean };
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: "node:fs"): Fs } }
).process.getBuiltinModule("node:fs");
const URLCtor = (globalThis as unknown as { URL: new (path: string, base: string) => object }).URL;
const root = new URLCtor(
  "../../../crates/burn-core/tests/window-folder/",
  (import.meta as unknown as { url: string }).url,
);
const files: Record<string, Uint8Array<ArrayBuffer>> = {};
for (const name of fs.readdirSync(root, { recursive: true })) {
  const path = name.replaceAll("\\", "/");
  const url = new URLCtor(path, `${root}`);
  if (fs.statSync(url).isFile()) files[path] = fs.readFileSync(url);
}
const decoder = new (
  globalThis as unknown as { TextDecoder: new () => { decode(b: Uint8Array): string } }
).TextDecoder();
const encoder = new (
  globalThis as unknown as { TextEncoder: new () => { encode(t: string): Uint8Array<ArrayBuffer> } }
).TextEncoder();
const folder = "windows/mainnet-beta-483134774-483134782";
const read = (name: string) => decoder.decode(files[`${folder}/${name}`] as Uint8Array);
const summary = WindowSummary.parse(JSON.parse(read("window.json")));

const NOTE = "# A note\n\nNothing about the window.\n";
const noteOnly = buildIndex([{ path: "notes/a.md", content: NOTE }]);

describe("a window the Rust writer produced", () => {
  it("accounts for every slot it was asked for", () => {
    const { asked, read, skipped, notRead } = summary.slots;
    expect(read + skipped + notRead).toBe(asked);
    const spans = [...summary.settled, ...summary.gaps].map((s) => Number(s.to) - Number(s.from));
    expect(spans.reduce((a, b) => a + b, 0)).toBe(asked);
  });

  it("has a table for each block it read, with the SHA-256 its record names", async () => {
    const records = Object.keys(files).filter((path) => /\/blocks\/\d+\.json$/.test(path));
    expect(records).toHaveLength(summary.slots.read);
    for (const path of records) {
      const block = WindowBlock.parse(JSON.parse(decoder.decode(files[path] as Uint8Array)));
      const table = files[path.replace(/json$/, "csv")] as Uint8Array<ArrayBuffer>;
      expect(block.table).toBe(`sha256:${await sha256Hex(table)}`);
      expect(decoder.decode(table).trimEnd().split("\n")).toHaveLength(block.transfers + 1);
    }
  });
});

describe("the knowledge graph", () => {
  it("leaves windows out however a case's files reach it", async () => {
    const all = { ...files, "notes/a.md": encoder.encode(NOTE) };
    const source = new FixtureSource({ files: all });
    const whole = await buildIndexFromSource(source);
    expect(whole.graph.nodes()).toEqual(noteOnly.graph.nodes());
    expect(whole.graph.size).toBe(noteOnly.graph.size);
    expect(whole.problems).toEqual([]);

    const incremental = createIncrementalIndex([]);
    const changes = Object.keys(all).map((path) => ({ type: "added" as const, path }));
    await applyCaseChanges(incremental, source, changes);
    expect([...incremental.index.graph.nodes()]).toEqual(noteOnly.graph.nodes());

    const reply = createIndexHost().handle({
      type: "build",
      files: Object.entries(all).map(([path, bytes]) => ({ path, bytes: bytes.slice().buffer })),
    });
    expect(reply).toMatchObject({ type: "built", nodes: noteOnly.graph.order, problems: 0 });
  });

  it("reads a window's tables when it is handed them, each transfer exact", () => {
    const path = `${folder}/blocks/483134776.csv`;
    const index = buildIndex([{ path, content: read("blocks/483134776.csv") }]);
    const funds = [...(index.edgesByKind.get("funds") ?? [])];
    expect(funds).toHaveLength(4);
    for (const id of funds) {
      const edge = index.graph.getEdgeAttributes(id);
      expect(edge).toMatchObject({ identity: "exact", network: "mainnet-beta" });
    }
  });
});

describe("a window as coverage", () => {
  const [from, to] = [
    "ping6gwBZx1ccMMFyLgkVSupUmujYrFidEXuNRPq989",
    "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51",
  ].map((address) => nodeId.wallet("solana", address)) as [string, string];
  const tables = Object.keys(files)
    .filter((path) => path.endsWith(".csv"))
    .map((path) => ({ path, content: decoder.decode(files[path] as Uint8Array) }));
  const ask = (window: { from: string; to: string }, coverage = windowCoverage(summary)) =>
    evidenceQuery(buildIndex(tables), {
      predicate: { type: "path", from, to },
      network: "mainnet-beta",
      window,
      coverage,
    });

  it('makes "no path" complete inside a settled run, for any wallet', async () => {
    const [run] = summary.settled;
    const answer = await ask({ from: run?.fromTime as string, to: run?.toTime as string });
    expect(answer.path).toBeNull();
    expect(answer.coverage.state).toBe("complete");
  });

  it("makes it incomplete across a gap, and past the window's ends", async () => {
    const [first, last] = summary.settled;
    const across = await ask({ from: first?.fromTime as string, to: last?.toTime as string });
    expect(across.coverage).toMatchObject({ state: "incomplete", gaps: [{ kind: "missing" }] });
    const past = await ask({ from: "2026-12-18T20:00:00Z", to: first?.toTime as string });
    expect(past.coverage.state).toBe("incomplete");
  });

  it("is never complete when a transaction couldn't be decoded", async () => {
    const [run] = summary.settled;
    const coverage = windowCoverage({ ...summary, undecoded: 1 });
    const answer = await ask(
      { from: run?.fromTime as string, to: run?.toTime as string },
      coverage,
    );
    expect(answer.coverage).toMatchObject({
      state: "incomplete",
      gaps: [{ kind: "stopped" }, { kind: "stopped" }],
    });
  });
});
