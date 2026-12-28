import type { CaseEntry } from "@burn/case-model";
import type { TreeNode } from "@burn/ui";
import { describe, expect, it } from "vitest";
import { treeOf } from "./tree";

const files = (...paths: string[]) =>
  paths.map((path): CaseEntry => ({ kind: "file", path, size: 1 }));
const shape = (nodes: readonly TreeNode[]): unknown[] =>
  nodes.map(({ name, kind, count, children }) =>
    kind === "file" ? name : [name, count, shape(children ?? [])],
  );

describe("treeOf", () => {
  it("puts folders first, and counts to ten as a person does", () => {
    expect(shape(treeOf(files("b.md", "W-10.md", "W-2.md", "a.md", "z/x.md")))).toEqual([
      ["z", 1, ["x.md"]],
      "a.md",
      "b.md",
      "W-2.md",
      "W-10.md",
    ]);
  });

  it("counts the files of a folder all the way down, and an empty one as none", () => {
    const entries: CaseEntry[] = [
      ...files("data/raw/a.csv", "data/raw/b.csv", "data/c.csv"),
      { kind: "folder", path: "data" },
      { kind: "folder", path: "data/later" },
    ];
    expect(shape(treeOf(entries))).toEqual([
      ["data", 3, [["later", 0, []], ["raw", 2, ["a.csv", "b.csv"]], "c.csv"]],
    ]);
  });

  it("gives every node its path, and is the same whatever the order", () => {
    const list = files("a/b/c.md", "a/d.md", "e.md");
    expect(treeOf(list)[0]?.children?.[0]?.children?.[0]).toEqual({
      path: "a/b/c.md",
      name: "c.md",
      kind: "file",
    });
    expect(treeOf([...list].reverse())).toEqual(treeOf(list));
    expect(treeOf([])).toEqual([]);
  });
});
