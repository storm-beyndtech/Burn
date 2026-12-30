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
  expect(await loaded.source.list()).toEqual(await source.list());
  expect(await loaded.source.read("photo.png")).toEqual(files["photo.png"]);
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

// BW-08-08: a case's own flow file, and a stretch of the chain beside it.
const from = `0x${"a1".repeat(20)}`;
const to = `0x${"b2".repeat(20)}`;
const flow = {
  case: { id: "FLOW-1", title: "One payment" },
  nodes: [from, to].map((address) => ({
    address,
    role: "counterparty",
    label: null,
    chains: ["ethereum"],
  })),
  events: [
    {
      id: "E1",
      chain: "ethereum",
      timestamp_utc: "2026-01-02T03:04:05Z",
      tx: `0x${"c3".repeat(32)}`,
      from,
      to,
      asset: "ETH",
      amount: "1",
      amount_units: "1000000000000000000",
    },
  ],
  timeline: [],
};

it("reads the money out of a flow file, and opens the records it made", async () => {
  const source = new FixtureSource({ files: { ...files, "burn/one.json": JSON.stringify(flow) } });
  const loaded = await loadFolderCase(source, inline());
  const { graph } = loaded.index;
  expect(graph.filterNodes((_, node) => node.kind === "wallet")).toHaveLength(2);
  expect(graph.hasNode("note:00_CASE.md")).toBe(true);
  const made = `burn/one/wallets/ethereum/${from}.md`;
  expect(new TextDecoder().decode(await loaded.source.read(made))).toContain(from);
  expect((await loaded.source.list()).some(({ path }) => path === made)).toBe(false);
  await expect(loaded.source.read("notes/none.md")).rejects.toBeInstanceOf(CaseSourceError);
});

it("leaves other JSON in burn/ alone, and says which flow file it can't read", async () => {
  const open = (content: string) =>
    loadFolderCase(new FixtureSource({ files: { ...files, "burn/x.json": content } }), inline());
  expect((await open('{"view":"map"}')).index.graph.hasNode("note:00_CASE.md")).toBe(true);
  await expect(open("{")).rejects.toThrow("burn/x.json isn't JSON");
  const stranger = { ...flow, nodes: flow.nodes.slice(1) };
  await expect(open(JSON.stringify(stranger))).rejects.toThrow(
    "burn/x.json can't be read as a flow",
  );
});

it("doesn't read a window of the chain into the graph", async () => {
  const handed: FolderFiles[] = [];
  const block = "windows/mainnet-beta-1-9/blocks/1.csv";
  await loadFolderCase(new FixtureSource({ files: { ...files, [block]: "a" } }), inline(handed));
  expect(handed[0]?.map(([path]) => path)).not.toContain(block);
});
