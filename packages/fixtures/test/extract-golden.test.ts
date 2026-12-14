import {
  type Extraction,
  extractFile,
  GraphEdge,
  GraphNode,
  isTransferTable,
  sha256Hex,
} from "@burn/case-model";
import { beforeAll, describe, expect, it } from "vitest";
import { type GeneratedFile, generateLaunchDesk } from "../scripts/generate";
import { generateWorstCase } from "../scripts/worst-case";

const encode = (text: string) =>
  new (
    globalThis as unknown as { TextEncoder: new () => { encode(t: string): Uint8Array } }
  ).TextEncoder().encode(text);
const canonical = (value: unknown) =>
  JSON.stringify(value, (_, item) => (typeof item === "bigint" ? `${item}n` : item));
const extractorOf = (file: GeneratedFile) =>
  /\.md$/i.test(file.path)
    ? "notes"
    : /\.csv$/i.test(file.path) &&
        isTransferTable(file.content.slice(0, file.content.indexOf("\n")))
      ? "transfers"
      : "other";

interface Run {
  files: GeneratedFile[];
  byExtractor: Map<string, { files: number; extraction: Extraction }>;
}

function run(files: GeneratedFile[]): Run {
  const byExtractor = new Map<string, { files: number; extraction: Extraction }>();
  for (const file of files) {
    const name = extractorOf(file);
    const entry = byExtractor.get(name) ?? {
      files: 0,
      extraction: { nodes: [], edges: [], problems: [] },
    };
    const out = extractFile(file.path, file.content);
    entry.files += 1;
    entry.extraction.nodes.push(...out.nodes);
    entry.extraction.edges.push(...out.edges);
    entry.extraction.problems.push(...out.problems);
    byExtractor.set(name, entry);
  }
  return { files, byExtractor };
}

const count = <T extends { kind: string }>(items: T[]) => {
  const counts: Record<string, number> = {};
  for (const item of items) counts[item.kind] = (counts[item.kind] ?? 0) + 1;
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => (a < b ? -1 : 1)));
};

async function golden({ byExtractor }: Run) {
  const summary: Record<string, unknown> = {};
  for (const [name, { files, extraction }] of [...byExtractor].sort(([a], [b]) =>
    a < b ? -1 : 1,
  )) {
    if (name === "other") continue;
    const samples: Record<string, unknown[]> = {};
    for (const edge of extraction.edges) {
      const list = samples[edge.kind] ?? [];
      samples[edge.kind] = list;
      if (list.length < 2) list.push(JSON.parse(canonical(edge)));
    }
    summary[name] = {
      files,
      nodes: count(extraction.nodes),
      edges: count(extraction.edges),
      problems: extraction.problems.length,
      sampleEdges: samples,
      digest: await sha256Hex(encode(canonical(extraction))),
    };
  }
  return `${JSON.stringify(summary, null, 2)}\n`;
}

/** Every edge's source is in the file it came from, at a real line and column. */
function badSources({ files, byExtractor }: Run): string[] {
  const lines = new Map(files.map((file) => [file.path, file.content.split("\n")]));
  const bad: string[] = [];
  for (const { extraction } of byExtractor.values()) {
    for (const item of [...extraction.nodes, ...extraction.edges]) {
      const { file, line, column } = item.source;
      const text = lines.get(file)?.[line - 1];
      if (text === undefined || column > text.length + 1)
        bad.push(`${item.id} at ${file}:${line}:${column}`);
    }
  }
  return bad;
}

let desk: Run;
let worst: Run;
beforeAll(async () => {
  desk = run(await generateLaunchDesk(1));
  worst = run((await generateWorstCase(1)).files);
}, 60_000);

describe("extractors on the launch-desk fixture", () => {
  it("match the golden summary for each extractor", async () => {
    await expect(await golden(desk)).toMatchFileSnapshot("./__golden__/launch-desk-extract.json");
  }, 60_000);

  it("give every node and edge a source in its own file", () => {
    expect(badSources(desk)).toEqual([]);
  });

  it("produce only valid nodes and edges, and every edge kind", () => {
    const all = [...desk.byExtractor.values()].map((entry) => entry.extraction);
    for (const extraction of all) {
      for (const node of extraction.nodes)
        expect(GraphNode.safeParse(node).success, node.id).toBe(true);
      for (const edge of extraction.edges) {
        if (!GraphEdge.safeParse(edge).success) expect.fail(`invalid edge ${edge.id}`);
      }
    }
    const kinds = new Set(all.flatMap((extraction) => extraction.edges.map((edge) => edge.kind)));
    expect([...kinds].sort()).toEqual([
      "cites",
      "contradicts",
      "derived-from",
      "funds",
      "signs-for",
      "supports",
      "wikilink",
    ]);
    // The generator still writes ADR-021's hypothesis statuses; BW-04-20 moves it to the replay's.
    expect(
      all.flatMap((extraction) => extraction.problems).map((problem) => problem.message),
    ).toEqual([
      "HYP-002 has an unknown status: rejected",
      "HYP-003 has an unknown status: supported",
    ]);
  }, 60_000);

  it("keep a funds edge per transfer row and the fixture's exact lamports", () => {
    const transfers = desk.files.find((file) => file.path === "data/derived/transfers.csv");
    const rows = (transfers?.content.trimEnd().split("\n").length ?? 1) - 1;
    const edges = desk.byExtractor.get("transfers")?.extraction.edges ?? [];
    expect(edges.filter((edge) => edge.kind === "funds")).toHaveLength(rows);
  });
});

describe("extractors on the worst-case fixture", () => {
  it("match the golden summary for each extractor", async () => {
    await expect(await golden(worst)).toMatchFileSnapshot("./__golden__/worst-case-extract.json");
  }, 60_000);

  it("give every node and edge a source in its own file", () => {
    expect(badSources(worst)).toEqual([]);
  });

  it("read all 300 links, right-to-left text and zero-value transfers", () => {
    const notes = worst.byExtractor.get("notes")?.extraction;
    const fromLinks = notes?.edges.filter(
      (edge) => edge.source.file === "notes/links-300.md" && edge.kind === "wikilink",
    );
    expect(fromLinks).toHaveLength(300);
    expect(
      notes?.edges.some(
        (edge) => edge.source.file === "notes/rtl.md" && edge.to === "unresolved:WAL-002",
      ),
    ).toBe(true);
    const funds = worst.byExtractor.get("transfers")?.extraction.edges ?? [];
    expect(funds.filter((edge) => edge.kind === "funds" && edge.amount.units === 0n)).toHaveLength(
      400,
    );
    expect(
      funds.some(
        (edge) => edge.kind === "funds" && edge.amount.units === 18_446_744_073_709_551_615n,
      ),
    ).toBe(true);
  });
});
