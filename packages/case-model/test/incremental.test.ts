import { describe, expect, it } from "vitest";
import {
  applyCaseChanges,
  createIncrementalIndex,
  type FileChange,
  followSource,
} from "../src/graph/incremental";
import { buildIndex, type CaseFile, type CaseIndex } from "../src/graph/index";
import { nodeId } from "../src/graph/types";
import { FixtureSource } from "../src/sources/FixtureSource";

// BW-04-13: an index kept up to date file by file is the index a full build gives. The random
// cases below are small and dense on purpose: every rule that reaches across files (names, paths
// and stems, placeholders, a transfer or a launch read twice, a wallet note standing for its wallet, mentions,
// ambiguous names) is hit by most edits. Keys are synthetic.

const addresses = [
  "6fc6XBh5fpoFXDAwvMPakBt8w9U13L7VxrSce2uFpi39",
  "2b5NhFxybtLo5w4mPEqbx5CsfrA861cBYumvWnJ2uCoo",
  "7biWg5uJmRLzerGHEz8tFd74uaMrNBf2MTeea6g6Cd9o",
  "EiSzonxXNpK622F4pKiWUjuUk3upJ8LsFYyydUqA5VQJ",
];
const signatures = [
  "2UrPAcs6DjVDJ25qB65sKnZRbfbYw8k8SdwcxPV6VYuGCGs2J1KXT22Za82pFPR7xNGjqKPGGNFJwQetxxFrmJUn",
  "6ZkzLsE3BTYxjSu23bX2kGKf9PDTmRTsXPB7LxUwQWPRQHXWp9JQBKYQjptq2ctKVykSNR8iKmx12J2D8BivTFk",
  "Y9b2JhE6JpEQqCBJMCfp2jqpQz8vRq8V1zSoqXUDAGxCaQac68D298WNLdsB1VibQoRHqx1ddDqWvPkcDCdoKgb",
];
const mints = [
  "61A7i2ckXBphMFoadE6AsdkTP4WaZEtotnjsUgSBY3An",
  "5dfqSuC3vX2u3W1dpkeTAJ96SSsdJxu2EWZkVo8q8BaG",
];
const records = ["OBS-001", "OBS-002", "HYP-001", "WAL-001", "WAL-002", "TX-001"];
const labels = ["Farm B", "Farm  B", "Desk 2", "Desk"];
const paths = [
  "notes/a.md",
  "notes/A.md",
  "archive/notes/a.md",
  "notes/b.md",
  "observations/OBS-001.md",
  "observations/OBS-002.md",
  "hypotheses/HYP-001.md",
  "entities/wallets/WAL-001.md",
  "entities/wallets/WAL-002.md",
  "entities/transactions/TX-001.md",
  "entities/transactions/TX-002.md",
  "data/derived/transfers.csv",
  "data/raw/hub.csv",
  "data/raw/relay.csv",
  "data/notes.json",
  "data/derived/launches.json",
  "data/raw/scan.json",
];

const decoder = new (
  globalThis as unknown as { TextDecoder: new () => { decode(bytes: Uint8Array): string } }
).TextDecoder();

/** mulberry32: a small seeded generator, so a failing seed replays exactly. */
function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function writer(next: () => number) {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  const some = <T>(list: readonly T[], most: number) =>
    Array.from({ length: Math.floor(next() * (most + 1)) }, () => pick(list));
  const link = () =>
    pick([
      "[[notes/a]]",
      "[[a]]",
      "[[A]]",
      "[[b]]",
      "[[archive/notes/a]]",
      `[[${pick(records)}]]`,
      `[[${pick(records)}]]`,
      "[[nowhere]]",
      `[[${pick(signatures)}]]`,
      `[[${pick(addresses)}]]`,
    ]);
  const mention = () =>
    pick([...records, ...labels, ...addresses, ...signatures, "Timeline", "OBS-009"]);
  const body = () =>
    [
      `# ${pick(["Notes", ...records, ...labels])}`,
      ...some([0, 1, 2], 4).map(() =>
        [link(), mention(), "and", mention(), `\`${mention()}\``, link()]
          .slice(0, 2 + pick([0, 2, 4]))
          .join(" "),
      ),
    ].join("\n");
  const wallet = () => (next() < 0.7 ? `"[[${pick(["WAL-001", "WAL-002"])}]]"` : pick(addresses));

  return (path: string): string => {
    if (path === "data/notes.json") return '{"note": "not read"}';
    if (path.endsWith(".json"))
      return JSON.stringify(
        some([0], 3).map(() => ({
          mint: pick(mints),
          creator: next() < 0.6 ? pick(["WAL-001", "WAL-002"]) : pick(addresses),
          ...(next() < 0.7 ? { signature: pick(signatures) } : {}),
        })),
      );
    if (path.endsWith(".csv")) {
      // Half the tables state instruction positions and networks (BW-05-13), so exact identity,
      // conflicts, ambiguous rows and networks kept apart are all hit across files.
      const positioned = next() < 0.5;
      const rows = some([0], 4).map(() => {
        const from = pick(addresses);
        const row = `${pick(signatures)},2026-06-01T00:03:17Z,${from},${pick(addresses)},${pick(["5", "7", "918524820"])},${next() < 0.5 ? from : pick(addresses)},${next() < 0.2 ? "cosign" : "transfer"}`;
        return positioned
          ? `${row},${pick(["", "0", "1", "1.0"])},${pick(["", "mainnet-beta", "mainnet-beta", "devnet"])}`
          : row;
      });
      const header = "signature,block_time,from_address,to_address,lamports,fee_payer,kind";
      return [positioned ? `${header},instruction,network` : header, ...rows].join("\n");
    }
    if (path.includes("/transactions/"))
      return [
        "---",
        "type: transaction",
        `id: ${pick(["TX-001", "TX-002"])}`,
        `signature: ${pick(signatures)}`,
        `from_wallet: ${wallet()}`,
        `to_wallet: ${wallet()}`,
        `amount_lamports: ${pick(["5", "7", "918524820"])}`,
        ...(next() < 0.5 ? [`fee_payer: ${wallet()}`] : []),
        ...(next() < 0.4 ? ["signers:", `  - ${wallet()}`, `  - ${wallet()}`] : []),
        "---",
        body(),
      ].join("\n");
    if (path.includes("/wallets/"))
      return [
        "---",
        "type: wallet",
        `id: ${pick(["WAL-001", "WAL-002", "OBS-001"])}`,
        `address: ${pick(addresses)}`,
        ...(next() < 0.6 ? [`public_label: ${pick(labels)}`] : []),
        ...(next() < 0.3 ? ["aliases:", `  - ${pick(labels)}`] : []),
        "---",
        body(),
      ].join("\n");
    if (path.startsWith("observations/") || path.startsWith("hypotheses/")) {
      const type = path.startsWith("hypotheses/") || next() < 0.2 ? "hypothesis" : "observation";
      return [
        "---",
        `type: ${type}`,
        `id: ${pick(records)}`,
        ...(type === "observation" ? ["status: verified"] : ["status: open"]),
        ...(next() < 0.5 ? ["supports:", `  - "[[${pick(records)}]]"`] : []),
        "---",
        body(),
        "",
        `> [!claim observed 0.9] ${link()} ${mention()} Receipts: ${link()}`,
        "> ^clm-001",
      ].join("\n");
    }
    return next() < 0.3
      ? ["---", `id: ${pick(records)}`, `public_label: ${pick(labels)}`, "---", body()].join("\n")
      : body();
  };
}

const bigints = (_: string, value: unknown) => (typeof value === "bigint" ? `${value}n` : value);
const sorted = <T>(list: T[], key: (item: T) => string) =>
  list.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));

/** Everything an index holds, in an order that doesn't depend on how it was built. */
function snapshot(index: CaseIndex) {
  const { graph } = index;
  const byKind = (map: Map<string, Set<string>>) =>
    sorted(
      [...map].map(([kind, ids]) => [kind, [...ids].sort()] as const),
      ([kind]) => kind,
    );
  return JSON.parse(
    JSON.stringify(
      {
        nodes: sorted(
          graph.mapNodes((id, attributes) => ({ id, attributes })),
          (node) => node.id,
        ),
        edges: sorted(
          graph.mapEdges((id, attributes, source, target) => ({ id, source, target, attributes })),
          (edge) => edge.id,
        ),
        nodesByKind: byKind(index.nodesByKind),
        edgesByKind: byKind(index.edgesByKind),
        files: sorted([...index.files], ([path]) => path),
        problems: index.problems,
      },
      bigints,
    ),
  );
}

describe("incremental index", () => {
  it("builds the graph the full build gives", () => {
    const write = writer(random(7));
    const files = paths.map((path) => ({ path, content: write(path) }));
    expect(snapshot(createIncrementalIndex(files).index)).toEqual(snapshot(buildIndex(files)));
  });

  it("matches a full rebuild after every batch of random edits (property)", () => {
    let batches = 0;
    let crossFile = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const next = random(seed);
      const write = writer(next);
      const files = new Map<string, string>();
      for (const path of paths) if (next() < 0.5) files.set(path, write(path));
      const incremental = createIncrementalIndex(
        [...files].map(([path, content]) => ({ path, content })),
      );
      for (let step = 0; step < 25; step++) {
        const changes: FileChange[] = [];
        for (const path of new Set(
          [
            paths[Math.floor(next() * paths.length)] ?? "",
            paths[Math.floor(next() * paths.length)] ?? "",
          ].slice(0, next() < 0.7 ? 1 : 2),
        )) {
          if (files.has(path) && next() < 0.3) {
            files.delete(path);
            changes.push({ type: "removed", path });
          } else {
            const content = write(path);
            changes.push({ type: files.has(path) ? "changed" : "added", path, content });
            files.set(path, content);
          }
        }
        const change = incremental.apply(changes);
        const full = buildIndex([...files].map(([path, content]) => ({ path, content })));
        const label = `seed ${seed}, step ${step}: ${changes.map((c) => `${c.type} ${c.path}`).join(", ")}`;
        expect(snapshot(incremental.index), label).toEqual(snapshot(full));
        batches++;
        // How often an edit reached beyond its own files: what makes this test worth having.
        const own = new Set(changes.map((c) => c.path));
        const touched = [...change.edges.added, ...change.edges.changed, ...change.edges.removed];
        if (
          touched.some((id) => {
            const edge = incremental.index.graph.hasEdge(id)
              ? incremental.index.graph.getEdgeAttributes(id)
              : full.graph.hasEdge(id)
                ? full.graph.getEdgeAttributes(id)
                : undefined;
            return edge !== undefined && !own.has(edge.source.file);
          }) ||
          change.nodes.changed.some((id) => id.startsWith("unresolved:"))
        )
          crossFile++;
      }
    }
    expect(batches).toBe(1000);
    expect(crossFile).toBeGreaterThan(100);
  }, 60_000);

  it("resolves a placeholder when its target appears, and brings it back when it goes", () => {
    const files: CaseFile[] = [
      { path: "notes/a.md", content: "# A\n\n[[OBS-007]] and [[OBS-007]]\n" },
    ];
    const incremental = createIncrementalIndex(files);
    const { graph } = incremental.index;
    expect(graph.getNodeAttribute("unresolved:OBS-007", "sources")).toHaveLength(2);

    const observation = "---\ntype: observation\nid: OBS-007\nstatus: draft\n---\n# OBS-007\n";
    const added = incremental.apply([
      { type: "added", path: "observations/OBS-007.md", content: observation },
    ]);
    expect(graph.hasNode("unresolved:OBS-007")).toBe(false);
    expect(graph.outNeighbors(nodeId.note("notes/a.md"))).toEqual([nodeId.observation("OBS-007")]);
    expect(added.nodes.removed).toEqual(["unresolved:OBS-007"]);
    expect(added.files).toEqual(["observations/OBS-007.md"]);

    incremental.apply([{ type: "removed", path: "observations/OBS-007.md" }]);
    expect(graph.hasNode(nodeId.observation("OBS-007"))).toBe(false);
    expect(graph.outNeighbors(nodeId.note("notes/a.md"))).toEqual(["unresolved:OBS-007"]);
  });

  it("reports nothing for a file saved unchanged", () => {
    const content =
      "---\nid: OBS-001\ntype: observation\n---\n# OBS-001\n\nSee [[b]] and Desk 2.\n";
    const incremental = createIncrementalIndex([
      { path: "observations/OBS-001.md", content },
      { path: "notes/b.md", content: "---\npublic_label: Desk 2\n---\n# B\n" },
    ]);
    const change = incremental.apply([
      { type: "changed", path: "observations/OBS-001.md", content },
    ]);
    expect(change.nodes).toEqual({ added: [], changed: [], removed: [] });
    expect(change.edges).toEqual({ added: [], changed: [], removed: [] });
  });

  it("follows a source's watch() batches in order, reading each changed file once", async () => {
    const source = new FixtureSource({
      files: { "notes/a.md": "# A\n\n[[b]]\n", "notes/b.md": "# B\n" },
    });
    const incremental = createIncrementalIndex([
      { path: "notes/a.md", content: "# A\n\n[[b]]\n" },
      { path: "notes/b.md", content: "# B\n" },
    ]);
    const seen: string[][] = [];
    let resolve = () => {};
    const done = new Promise<void>((settle) => {
      resolve = settle;
    });
    const stop = followSource(incremental, source, {
      onChange: (change) => {
        seen.push(change.files);
        if (seen.length === 3) resolve();
      },
    });
    source.put("notes/c.md", "# C\n\n[[a]]\n");
    source.remove("notes/b.md");
    source.put("notes/b.md", "# B again\n");
    await done;
    stop();
    expect(seen).toEqual([["notes/c.md"], ["notes/b.md"], ["notes/b.md"]]);
    const files = await Promise.all(
      ["notes/a.md", "notes/b.md", "notes/c.md"].map(async (path) => ({
        path,
        content: decoder.decode(await source.read(path)),
      })),
    );
    expect(snapshot(incremental.index)).toEqual(snapshot(buildIndex(files)));
  });

  it("counts a file gone before it is read as removed", async () => {
    const source = new FixtureSource({ files: { "notes/a.md": "# A\n" } });
    const incremental = createIncrementalIndex([{ path: "notes/a.md", content: "# A\n" }]);
    const change = await applyCaseChanges(incremental, source, [
      { type: "changed", path: "notes/gone.md" },
    ]);
    expect(change.files).toEqual([]);
    expect(incremental.index.files.has("notes/gone.md")).toBe(false);
  });
});
