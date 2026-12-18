import { describe, expect, it } from "vitest";
import type { CaseChange, CaseEntry, CaseSource } from "../src/sources/CaseSource";
import { caseSourceContract, caseSourceContractTree } from "../src/sources/contract";
import { FixtureSource } from "../src/sources/FixtureSource";

const fixture = {
  create: async (tree: ConstructorParameters<typeof FixtureSource>[0]) => new FixtureSource(tree),
  change: async (source: CaseSource, path: string, content: Uint8Array | null) => {
    const fixtureSource = source as FixtureSource;
    if (content === null) fixtureSource.remove(path);
    else fixtureSource.put(path, content);
  },
  watchTimeoutMs: 50,
  quietMs: 20,
};

describe("CaseSource contract", () => {
  it("FixtureSource passes it", async () => {
    expect(await caseSourceContract(fixture)).toEqual([]);
  });

  it("passes it read-only, with the watch rules skipped", async () => {
    expect(await caseSourceContract({ create: fixture.create })).toEqual([]);
  });
});

// The contract has to catch broken sources, or a pass means nothing.
describe("the contract catches", () => {
  const broken = (override: (source: FixtureSource) => Partial<CaseSource>) => ({
    ...fixture,
    create: async (tree: ConstructorParameters<typeof FixtureSource>[0]) => {
      const source = new FixtureSource(tree);
      return Object.assign(source, override(source));
    },
  });
  const failuresOf = async (override: (source: FixtureSource) => Partial<CaseSource>) =>
    caseSourceContract(broken(override));

  it("an unsorted or incomplete listing", async () => {
    const reversed = await failuresOf((source) => {
      const list = source.list.bind(source);
      return { list: async () => (await list()).reverse() };
    });
    expect(reversed[0]).toMatch(/^list: expected/);
    const noFolders = await failuresOf((source) => {
      const list = source.list.bind(source);
      return {
        list: async () => (await list()).filter((entry: CaseEntry) => entry.kind === "file"),
      };
    });
    expect(noFolders[0]).toMatch(/^list: expected/);
  });

  it("shared or altered bytes", async () => {
    const shared = new Map<string, Uint8Array>();
    const failures = await failuresOf((source) => {
      const read = source.read.bind(source);
      return {
        read: async (path: string) => {
          const bytes = shared.get(path) ?? (await read(path));
          shared.set(path, bytes);
          return bytes;
        },
      };
    });
    expect(failures).toContain("read: changing a result changed CASE.md");
  });

  it("a refusal without a code", async () => {
    const failures = await failuresOf((source) => {
      const read = source.read.bind(source);
      return {
        read: async (path: string) => {
          if (path === "missing.md") throw new Error("ENOENT");
          return read(path);
        },
      };
    });
    expect(failures).toEqual([
      'read: "missing.md" should be refused as not-found, got a Error without a code',
    ]);
  });

  it("a listener that's never told, told twice or never stopped", async () => {
    const silent = await failuresOf(() => ({ watch: () => () => undefined }));
    expect(silent).toContain("watch: the first listener wasn't told notes/funding.md was changed");

    const doubled = await failuresOf((source) => {
      const watch = source.watch.bind(source);
      return {
        watch: (listener: (changes: CaseChange[]) => void) =>
          watch((changes) => {
            listener(changes);
            listener(changes);
          }),
      };
    });
    expect(doubled).toContain("watch: notes/funding.md was reported more than once for one change");

    const unstoppable = await failuresOf((source) => {
      const watch = source.watch.bind(source);
      return {
        watch: (listener: (changes: CaseChange[]) => void) => {
          watch(listener);
          return () => undefined;
        },
      };
    });
    expect(unstoppable).toContain("watch: a stopped listener was still called");
  });
});

describe("FixtureSource", () => {
  it("refuses a tree with a path outside the case or a file used as a folder", () => {
    expect(() => new FixtureSource({ files: { "../x.md": "" } })).toThrow(/invalid-path/);
    expect(() => new FixtureSource({ files: { notes: "", "notes/a.md": "" } })).toThrow(
      /invalid-path/,
    );
    expect(() => new FixtureSource({ files: { a: "" }, emptyFolders: ["a"] })).toThrow(
      /invalid-path/,
    );
  });

  it("keeps a folder after its last file is removed, as a disk would", async () => {
    const source = new FixtureSource({ files: { "notes/a.md": "a" } });
    source.remove("notes/a.md");
    expect(await source.list()).toEqual([{ kind: "folder", path: "notes" }]);
    await expect(source.read("notes")).rejects.toMatchObject({ code: "not-a-file" });
  });

  it("won't write a file over a folder", () => {
    const source = new FixtureSource(caseSourceContractTree);
    expect(() => source.put("notes", "x")).toThrow(/not-a-file/);
    expect(() => source.put("reviews", "x")).toThrow(/not-a-file/);
    expect(() => source.put("CASE.md/x.md", "x")).toThrow(/invalid-path/);
  });

  it("reports one change per put or remove", () => {
    const source = new FixtureSource({ files: {} });
    const seen: CaseChange[][] = [];
    const stop = source.watch((changes) => seen.push(changes));
    source.put("a.md", "1");
    source.put("a.md", "2");
    source.remove("a.md");
    stop();
    source.put("b.md", "3");
    expect(seen).toEqual([
      [{ type: "added", path: "a.md" }],
      [{ type: "changed", path: "a.md" }],
      [{ type: "removed", path: "a.md" }],
    ]);
  });
});
