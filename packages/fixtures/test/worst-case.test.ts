import { FixtureSource, SolanaAddress } from "@burn/case-model";
import { beforeAll, describe, expect, it } from "vitest";
import type { GeneratedCase } from "../scripts/generate";
import {
  generateWorstCase,
  LONG_FOLDER_NAME,
  LONG_LABEL,
  LONG_NOTE_NAME,
  WORST_CASE,
} from "../scripts/worst-case";

let generated: GeneratedCase;
const file = (path: string) => {
  const found = generated.files.find((item) => item.path === path);
  if (!found) throw new Error(`${path} wasn't generated`);
  return found.content;
};
const utf8Length = (text: string) =>
  new (
    globalThis as unknown as { TextEncoder: new () => { encode(t: string): Uint8Array } }
  ).TextEncoder().encode(text).byteLength;

beforeAll(async () => {
  generated = await generateWorstCase(1);
}, 60_000);

describe("worst-case fixture (08-guardrails)", () => {
  it("is the same for the same seed", async () => {
    const again = await generateWorstCase(1);
    expect(again.emptyFolders).toEqual(generated.emptyFolders);
    expect(again.files.map((item) => item.path)).toEqual(generated.files.map((item) => item.path));
    for (const [index, item] of again.files.entries()) {
      expect(item.content === generated.files[index]?.content, item.path).toBe(true);
    }
  }, 60_000);

  it("has 120-character names, empty folders and an empty file", () => {
    for (const name of [LONG_NOTE_NAME, LONG_FOLDER_NAME, LONG_LABEL])
      expect(name).toHaveLength(120);
    expect(generated.files.some((item) => item.path === `notes/${LONG_NOTE_NAME}.md`)).toBe(true);
    expect(generated.emptyFolders).toContain(LONG_FOLDER_NAME);
    expect(generated.emptyFolders.length).toBeGreaterThanOrEqual(2);
    expect(file("entities/wallets/WAL-001.md")).toContain(LONG_LABEL);
    expect(file("notes/empty.md")).toBe("");
  });

  it("has a 10,000-row CSV with zero-value transfers and a u64-sized amount", () => {
    const rows = file("data/derived/transfers-10k.csv").trimEnd().split("\n").slice(1);
    expect(rows).toHaveLength(WORST_CASE.csvRows);
    const amounts = rows.map((row) => BigInt(row.split(",")[6] ?? "x"));
    expect(amounts.filter((amount) => amount === 0n).length).toBe(
      WORST_CASE.csvRows / WORST_CASE.zeroEvery,
    );
    expect(amounts).toContain(18_446_744_073_709_551_615n);
    for (const row of rows.slice(0, 50)) {
      expect(SolanaAddress.safeParse(row.split(",")[3]).success).toBe(true);
    }
  });

  it("has a JSON file over 5MB that parses", () => {
    const trace = file("traces/TRC-001-full-export.json");
    expect(utf8Length(trace)).toBeGreaterThanOrEqual(WORST_CASE.jsonBytes);
    expect((JSON.parse(trace) as { hops: unknown[] }).hops.length).toBeGreaterThan(10_000);
  });

  it("has a note with 300 wikilinks, half of them unresolved", () => {
    const targets = [...file("notes/links-300.md").matchAll(/\[\[([^\]]+)\]\]/g)].map(
      (m) => m[1] ?? "",
    );
    expect(targets).toHaveLength(WORST_CASE.wikilinks);
    const notes = new Set(
      generated.files.map((item) => item.path.replace(/^.*\//, "").replace(/\.md$/, "")),
    );
    expect(targets.filter((target) => !notes.has(target))).toHaveLength(WORST_CASE.unresolvedLinks);
  });

  it("has right-to-left text in a note", () => {
    const note = file("notes/rtl.md");
    expect(note).toMatch(/[؀-ۿ]/); // Arabic
    expect(note).toMatch(/[֐-׿]/); // Hebrew
  });

  it("has missing receipts and contradicting observations", () => {
    const signatures = new Set(
      file("data/derived/transfers-10k.csv")
        .split("\n")
        .map((row) => row.split(",")[0]),
    );
    const cited = [
      ...file("observations/OBS-001.md").matchAll(/\[\[([1-9A-HJ-NP-Za-km-z]{80,90})\]\]/g),
    ].map((m) => m[1]);
    expect(cited.filter((sig) => !signatures.has(sig))).toHaveLength(1);
    expect(file("observations/OBS-002.md")).toMatch(/^contradicts: \["OBS-001"\]$/m);
    expect(file("observations/OBS-003.md")).not.toMatch(/Receipts:/);
  });

  it("loads into a FixtureSource with its empty folders", async () => {
    const source = new FixtureSource({
      files: Object.fromEntries(generated.files.map((item) => [item.path, item.content])),
      emptyFolders: generated.emptyFolders,
    });
    const entries = await source.list();
    expect(entries).toContainEqual({ kind: "folder", path: LONG_FOLDER_NAME });
    expect(entries).toContainEqual({ kind: "folder", path: "evidence/raw/empty" });
    expect(entries).toContainEqual({ kind: "file", path: "notes/empty.md", size: 0 });
  });
});
