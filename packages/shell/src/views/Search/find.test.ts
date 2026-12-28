import { describe, expect, it, vi } from "vitest";
import { type FoundFile, inOrder, KEPT, search, textsOf } from "./find";

const bytes = (text: string) => new TextEncoder().encode(text);
const sourceOf = (files: Record<string, string | Uint8Array>) => {
  const listeners = new Set<(changes: { type: "changed"; path: string }[]) => void>();
  return {
    read: vi.fn(async (path: string) => {
      const file = files[path];
      if (file === undefined) throw new Error("gone");
      return typeof file === "string" ? bytes(file) : file;
    }),
    watch: (listener: (changes: { type: "changed"; path: string }[]) => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    change(path: string, text: string) {
      files[path] = text;
      for (const listener of listeners) listener([{ type: "changed", path }]);
    },
  };
};
async function find(files: Record<string, string | Uint8Array>, words: string) {
  const found: FoundFile[] = [];
  const unread: string[] = [];
  await search({
    words,
    paths: Object.keys(files),
    texts: textsOf(sourceOf(files)).read,
    signal: new AbortController().signal,
    onFound: (file) => found.push(file),
    onUnread: (path) => unread.push(path),
  });
  return { found, unread };
}

describe("finding words in a case", () => {
  it("gives each line that has them, once, by its number in the file", async () => {
    const { found } = await find({ "a.md": "one\nHub H pays hub h\r\n\nthe HUB H\n" }, "hub h");
    expect(found).toEqual([
      {
        path: "a.md",
        named: false,
        count: 2,
        lines: [
          { number: 2, before: "", hit: "Hub H", after: " pays hub h" },
          { number: 4, before: "the ", hit: "HUB H", after: "" },
        ],
      },
    ]);
  });

  it("reads the words as they are, and not as a pattern", async () => {
    const { found } = await find({ "a.md": "0.5 SOL (net)\n015 SOL net" }, "0.5 SOL (");
    expect(found[0]?.count).toBe(1);
  });

  it("finds words that a stretch of the text would cut in two", async () => {
    const line = 1 << 20;
    const text = `${"x".repeat(line - 3)}needle${"y".repeat(50)}\nneedle`;
    const { found } = await find({ "a.json": text }, "needle");
    expect(found[0]?.lines.map(({ number }) => number)).toEqual([1, 2]);
    expect(found[0]?.lines[0]?.before).toBe(`…${"x".repeat(14)}`);
  });

  it("counts every line of a long file, and keeps the first", async () => {
    const { found } = await find({ "a.csv": "row\n".repeat(KEPT + 50) }, "row");
    expect(found[0]?.count).toBe(KEPT + 50);
    expect(found[0]?.lines).toHaveLength(KEPT);
    expect(found[0]?.lines.at(-1)?.number).toBe(KEPT);
  });

  it("finds a file by its name", async () => {
    const { found } = await find({ "wallets/WAL-001.md": "nothing here" }, "wal-001");
    expect(found).toEqual([{ path: "wallets/WAL-001.md", named: true, count: 0, lines: [] }]);
  });

  it("says which files it couldn't search, however they fail", async () => {
    const { found, unread } = await find(
      {
        "a.png": "hub",
        "b.bin": new Uint8Array([104, 117, 98, 0]),
        "c.md": new Uint8Array([0xff, 0xfe, 0x68]),
        "hub.pdf": "hub",
      },
      "hub",
    );
    expect(unread.sort()).toEqual(["a.png", "b.bin", "c.md", "hub.pdf"]);
    expect(found.map(({ path }) => path)).toEqual(["hub.pdf"]);
  });

  it("starts with what people wrote", () => {
    expect(inOrder(["a.csv", "b.md", "c.json", "d.txt"])).toEqual([
      "b.md",
      "d.txt",
      "a.csv",
      "c.json",
    ]);
  });

  it("stops when it is told to", async () => {
    const stop = new AbortController();
    const onFound = vi.fn(() => stop.abort());
    await search({
      words: "hub",
      paths: ["a.md", "b.md", "c.md"],
      texts: async () => "hub",
      signal: stop.signal,
      onFound,
      onUnread: () => {},
    });
    expect(onFound).toHaveBeenCalledOnce();
  });

  it("reads a file once, and again when it changes", async () => {
    const source = sourceOf({ "a.md": "one" });
    const { read, stop } = textsOf(source);
    await read("a.md");
    expect(await read("a.md")).toBe("one");
    expect(source.read).toHaveBeenCalledOnce();
    source.change("a.md", "two");
    expect(await read("a.md")).toBe("two");
    stop();
  });
});
