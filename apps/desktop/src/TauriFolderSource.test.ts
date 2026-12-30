import { CaseSourceError, caseSourceContract, FixtureSource } from "@burn/case-model";
import { expect, it, vi } from "vitest";
import { type Invoke, TauriFolderSource } from "./TauriFolderSource";

// BW-08-02. The Rust side's own tests cover the disk; here it is played by a case in memory.

const EVERY = 20;

/** Answers as `src-tauri/src/folder.rs` does: unsorted, with times, and refusals as plain objects. */
function machine(files: FixtureSource) {
  const times = new Map<string, number>();
  let now = 1;
  files.watch((changes) => {
    now += 1;
    for (const { path } of changes) times.set(path, now);
  });
  const invoke = vi.fn<Invoke>(async (command, args) => {
    if (command === "list_files")
      return (await files.list())
        .reverse()
        .map((each) =>
          each.kind === "file" ? { ...each, modified: times.get(each.path) ?? 1 } : each,
        );
    if (command !== "read_file") throw new Error(`no such command: ${command}`);
    try {
      return (await files.read(String(args?.path))).buffer;
    } catch (error) {
      const { code, path } = error as CaseSourceError;
      throw { code, path };
    }
  });
  return invoke;
}

it("passes the contract of every case source, changes on the disk included", async () => {
  let files = new FixtureSource({ files: {} });
  const failures = await caseSourceContract({
    create: async (tree) => {
      files = new FixtureSource(tree);
      return new TauriFolderSource(machine(files), EVERY);
    },
    change: async (_, path, content) => (content ? files.put(path, content) : files.remove(path)),
  });
  expect(failures).toEqual([]);
});

it("never asks the machine for a path that leaves the case", async () => {
  const invoke = machine(new FixtureSource({ files: { "a.md": "a" } }));
  const source = new TauriFolderSource(invoke, EVERY);
  await expect(source.read("../a.md")).rejects.toThrow(CaseSourceError);
  expect(invoke).not.toHaveBeenCalled();
});

it("says why the machine couldn't, in its words", async () => {
  const source = new TauriFolderSource(async () => {
    throw { code: "failed", path: "data", why: "Access is denied." };
  }, EVERY);
  await expect(source.list()).rejects.toThrow("data: Access is denied.");
});

it("looks no more once nobody watches, and holds its peace while a look fails", async () => {
  const files = new FixtureSource({ files: { "a.md": "a" } });
  const answers = machine(files);
  let broken = false;
  const invoke = vi.fn<Invoke>((command, args) =>
    broken ? Promise.reject(new Error("gone")) : answers(command, args),
  );
  const source = new TauriFolderSource(invoke, EVERY);
  await source.list();
  const told = vi.fn();
  const stop = source.watch(told);
  broken = true;
  await vi.waitFor(() => expect(invoke.mock.calls.length).toBeGreaterThan(2));
  expect(told).not.toHaveBeenCalled();
  broken = false;
  files.put("b.md", "b");
  await vi.waitFor(() => expect(told).toHaveBeenCalledWith([{ type: "added", path: "b.md" }]));
  stop();
  const looks = invoke.mock.calls.length;
  await new Promise((done) => setTimeout(done, EVERY * 4));
  expect(invoke.mock.calls.length).toBeLessThanOrEqual(looks + 1);
});
