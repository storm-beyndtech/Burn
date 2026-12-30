import { type CaseSource, CaseSourceError, FixtureSource } from "@burn/case-model";
import { expect, it, vi } from "vitest";
import type { CaseMessage } from "./case";
import { type FolderCaseWorker, type FolderFiles, loadFolderCase } from "./folder-case";
import { indexFolder } from "./folder-case.worker";

// BW-08-06: a case folder opened through its source, whatever the source reads.

// jsdom has no WebGL, and sigma, which the graph's own start brings, reads its constants as it loads.
vi.hoisted(() => {
  const constants = new Proxy({}, { get: () => 0 });
  const scope = globalThis as Record<string, unknown>;
  scope.WebGLRenderingContext ??= constants;
  scope.WebGL2RenderingContext ??= constants;
});

/** The worker's own work, done here. It keeps what it was handed. */
function inline(handed: FolderFiles[] = []) {
  return (): FolderCaseWorker => {
    let tell: (event: { data: CaseMessage }) => void = () => {};
    return {
      addEventListener: (type: string, listener: unknown) => {
        if (type === "message") tell = listener as typeof tell;
      },
      postMessage: (files: FolderFiles) => {
        handed.push(files);
        queueMicrotask(() => tell({ data: indexFolder(files) }));
      },
      terminate: () => {},
    } as FolderCaseWorker;
  };
}

const files = {
  "00_CASE.md": "# The case\n\nSee [[notes/funding]].\n",
  "notes/funding.md": "# Funding\n",
  "photo.png": new Uint8Array([1, 2, 3]),
};

it("indexes what the graph reads, and leaves the files to the source", async () => {
  const source = new FixtureSource({ files });
  const handed: FolderFiles[] = [];
  const loaded = await loadFolderCase(source, inline(handed));
  expect(handed[0]?.map(([path]) => path)).toEqual(["00_CASE.md", "notes/funding.md"]);
  expect(loaded.index.graph.getNodeAttributes("note:00_CASE.md").label).toBe("The case");
  expect(loaded.source).toBe(source);
  expect(loaded.runs).toEqual([]);
});

it("does without a file that went while it was read, and says when one couldn't be", async () => {
  const source = new FixtureSource({ files });
  const reading = (error: Error): CaseSource => ({
    list: () => source.list(),
    watch: source.watch.bind(source),
    read: (path) => (path === "notes/funding.md" ? Promise.reject(error) : source.read(path)),
  });
  const loaded = await loadFolderCase(
    reading(new CaseSourceError("not-found", "notes/funding.md")),
    inline(),
  );
  expect(loaded.index.graph.hasNode("note:notes/funding.md")).toBe(false);
  await expect(
    loadFolderCase(reading(new Error("notes/funding.md: Access is denied.")), inline()),
  ).rejects.toThrow("Access is denied.");
});

it("opens an empty folder as an empty case", async () => {
  const loaded = await loadFolderCase(new FixtureSource({ files: {} }), inline());
  expect(loaded.index.graph.order).toBe(0);
});
