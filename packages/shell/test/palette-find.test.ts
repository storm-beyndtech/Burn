import type { CaseEntry } from "@burn/case-model";
import { describe, expect, it } from "vitest";
import { findCommands, listed } from "../src/palette/commands";
import { fileFinder, LIMIT } from "../src/palette/files";

const entries = (paths: readonly string[]): CaseEntry[] =>
  paths.map((path) => ({ kind: "file", path, size: 1 }));

describe("files by a few letters", () => {
  const { find, paths } = fileFinder([
    { kind: "folder", path: "wallets" },
    ...entries(["00_CASE.md", "wallets/WAL-001.md", "wallets/WAL-011.md", "data/transfers.csv"]),
  ]);

  it("finds by the name, and marks the letters", () => {
    expect(find("transf")[0]).toEqual({
      id: "data/transfers.csv",
      title: "transfers.csv",
      path: "data/transfers.csv",
      marks: [0, 1, 2, 3, 4, 5],
      category: "data",
    });
  });

  it("finds by a folder too, and marks nothing in the name for it", () => {
    expect(find("wallets").map(({ marks }) => marks)).toEqual([[], []]);
  });

  it("puts a name before a folder, and files as good as each other in the list's order", () => {
    const { find: seek } = fileFinder(
      entries(["observations/OBS-012.md", "observations/OBS-010.md", "obs-1/readme.md"]),
    );
    const found = seek("obs1");
    expect(found.map(({ title }) => title)).toEqual(["OBS-010.md", "OBS-012.md", "readme.md"]);
    expect(found[0]?.marks).toEqual([0, 1, 2, 5]);
  });

  it("leaves folders out, and says nothing for letters no path has", () => {
    expect(paths).toHaveLength(4);
    expect(find("zzzz")).toEqual([]);
  });

  it("answers within 50 ms on 10,000 files", () => {
    const many = Array.from(
      { length: 10_000 },
      (_, at) => `data/raw/${at % 50}/OBS-${at}-transfer-${(at * 7919) % 9973}.json`,
    );
    const big = fileFinder(entries(many));
    const times = ["o", "obs", "obstr99", "raw7transfer"].map((query) => {
      const start = performance.now();
      expect(big.find(query).length).toBeLessThanOrEqual(LIMIT);
      return performance.now() - start;
    });
    expect(times.sort((a, b) => a - b)[2]).toBeLessThan(50);
  });
});

describe("commands in the palette", () => {
  const run = () => {};
  const commands = [
    { id: "map", title: "Show map", category: "View", run },
    { id: "toggle", title: "Show or hide map", category: "View", inPalette: false as const, run },
    { id: "undo", title: "Undo layout change", category: "Layout", when: "canUndo", run },
  ];
  const keys = [{ key: "Alt+2", command: "map" }];

  it("are those that apply now, with their keys", () => {
    expect(listed(commands, () => false, keys)).toEqual([
      { id: "map", title: "Show map", category: "View", kbd: ["Alt", "2"] },
    ]);
    expect(listed(commands, () => true, keys).map(({ id }) => id)).toEqual(["map", "undo"]);
  });

  it("are found by a few letters", () => {
    const items = listed(commands, () => true, keys);
    expect(findCommands(items, "undo")).toMatchObject([{ id: "undo", marks: [0, 1, 2, 3] }]);
    expect(findCommands(items, "zzz")).toEqual([]);
  });
});
