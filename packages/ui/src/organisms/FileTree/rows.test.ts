import { describe, expect, it } from "vitest";
import { foldersOf, heldRows, moveFor, openRows, rowOf, type TreeNode, typedRow } from "./rows";

const file = (path: string): TreeNode => ({
  path,
  name: path.split("/").at(-1) ?? path,
  kind: "file",
});
const folder = (path: string, children: TreeNode[]): TreeNode => ({
  ...file(path),
  kind: "folder",
  children,
});

const nodes = [
  folder("data", [folder("data/raw", [file("data/raw/a.csv")]), file("data/b.csv")]),
  folder("empty", []),
  file("Case.md"),
  file("notes.md"),
];
const names = (expanded: string[]) =>
  openRows(nodes, new Set(expanded)).map(({ node }) => node.path);

describe("openRows", () => {
  it("lists only what is in open folders", () => {
    expect(names([])).toEqual(["data", "empty", "Case.md", "notes.md"]);
    expect(names(["data", "empty"])).toEqual([
      "data",
      "data/raw",
      "data/b.csv",
      "empty",
      "Case.md",
      "notes.md",
    ]);
  });

  it("keeps a folder inside a shut one shut", () => {
    expect(names(["data/raw"])).toEqual(["data", "empty", "Case.md", "notes.md"]);
  });

  it("knows each row's depth, folder and place", () => {
    const rows = openRows(nodes, new Set(["data", "data/raw"]));
    expect(rows.map(({ depth, parent, place, beside }) => [depth, parent, place, beside])).toEqual([
      [0, -1, 1, 4],
      [1, 0, 1, 2],
      [2, 1, 1, 1],
      [1, 0, 2, 2],
      [0, -1, 2, 4],
      [0, -1, 3, 4],
      [0, -1, 4, 4],
    ]);
  });
});

describe("rowOf", () => {
  const at = new Map(names(["data"]).map((path, index) => [path, index]));

  it("finds a row, or the nearest folder of it that shows", () => {
    expect(foldersOf("data/raw/a.csv")).toEqual(["data", "data/raw"]);
    expect(rowOf(at, "data/b.csv")).toBe(2);
    expect(rowOf(at, "data/raw/a.csv")).toBe(1);
    expect(rowOf(at, "gone.md")).toBe(0);
    expect(rowOf(at, undefined)).toBe(0);
  });
});

describe("moveFor", () => {
  const expanded = new Set(["data", "empty"]);
  const rows = openRows(nodes, expanded);
  const move = (key: string, from: number) => moveFor(key, rows, from, 3, expanded);

  it.each([
    ["ArrowDown", 0, 1],
    ["ArrowDown", 5, 5],
    ["ArrowUp", 0, 0],
    ["PageDown", 1, 4],
    ["PageDown", 4, 5],
    ["PageUp", 4, 1],
    ["Home", 4, 0],
    ["End", 0, 5],
    // Into an open folder, and out to the folder a row is in.
    ["ArrowRight", 0, 1],
    ["ArrowLeft", 2, 0],
    // An open folder with nothing in it, a file, and the top: nowhere to go.
    ["ArrowRight", 3, 3],
    ["ArrowRight", 2, 2],
    ["ArrowLeft", 4, 4],
  ])("%s from row %i goes to row %i", (key, from, to) => {
    expect(move(key, from)).toEqual({ to });
  });

  it("opens a shut folder and shuts an open one", () => {
    expect(move("ArrowRight", 1)).toEqual({ toggle: "data/raw" });
    expect(move("ArrowLeft", 0)).toEqual({ toggle: "data" });
  });

  it("leaves other keys, and an empty tree, alone", () => {
    expect(move("a", 0)).toBeUndefined();
    expect(moveFor("End", [], 0, 3, expanded)).toBeUndefined();
  });
});

describe("heldRows", () => {
  const leaf = (path: string): TreeNode => ({ path, name: path, kind: "file" });
  const tree: TreeNode[] = [
    {
      ...leaf("a"),
      kind: "folder",
      children: [
        { ...leaf("a/b"), kind: "folder", children: ["1", "2", "3"].map((n) => leaf(`a/b/${n}`)) },
        leaf("a/4"),
      ],
    },
    leaf("z"),
  ];
  // 0 a, 1 a/b, 2 a/b/1, 3 a/b/2, 4 a/b/3, 5 a/4, 6 z
  const rows = openRows(tree, new Set(["a", "a/b"]));

  it.each([
    [0, []],
    [1, [0, 1]],
    [2, [0, 1]],
    [3, [0, 1]],
    [4, [0]],
    [5, [0]],
    [6, []],
  ])("holds the folders of what is under them, from row %i", (top, held) => {
    expect(heldRows(rows, top)).toEqual(held);
  });
});

describe("typedRow", () => {
  it("takes two of one letter as the start of a name that has them", () => {
    const names = ["queries", "00_CASE.md", "01_TIMELINE.md"];
    const list = openRows(
      names.map((name) => ({ path: name, name, kind: "file" })),
      new Set(),
    );
    expect(typedRow(list, 0, "0")).toBe(1);
    expect(typedRow(list, 1, "00")).toBe(1);
    expect(typedRow(list, 1, "0")).toBe(2);
  });

  const rows = openRows(
    ["alpha", "beta", "bravo", "Bit"].map((name) => file(name)),
    new Set(),
  );

  it("goes from match to match on one letter, and round again", () => {
    expect(typedRow(rows, 0, "b")).toBe(1);
    expect(typedRow(rows, 1, "bb")).toBe(2);
    expect(typedRow(rows, 3, "B")).toBe(1);
  });

  it("stays on a row that still fits a longer word", () => {
    expect(typedRow(rows, 1, "be")).toBe(1);
    expect(typedRow(rows, 1, "br")).toBe(2);
    expect(typedRow(rows, 0, "zz")).toBe(0);
  });
});
