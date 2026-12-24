import { describe, expect, it } from "vitest";
import { createIncrementalIndex } from "../src/graph/incremental";
import { buildIndex } from "../src/graph/index";
import { createQueryApi } from "../src/graph/query";
import { type GraphEdge, nodeId, type Standing, standingOf } from "../src/graph/types";

// BW-04-14: the query API over a small case with every kind of edge it filters on: links, a
// supports edge stated as a word, a contradicts edge stated as a number, and transfers on two
// days and one with no time. Keys are synthetic.

const A = "6fc6XBh5fpoFXDAwvMPakBt8w9U13L7VxrSce2uFpi39";
const B = "2b5NhFxybtLo5w4mPEqbx5CsfrA861cBYumvWnJ2uCoo";
const C = "7biWg5uJmRLzerGHEz8tFd74uaMrNBf2MTeea6g6Cd9o";
const D = "EiSzonxXNpK622F4pKiWUjuUk3upJ8LsFYyydUqA5VQJ";
const s1 =
  "2UrPAcs6DjVDJ25qB65sKnZRbfbYw8k8SdwcxPV6VYuGCGs2J1KXT22Za82pFPR7xNGjqKPGGNFJwQetxxFrmJUn";
const s2 =
  "6ZkzLsE3BTYxjSu23bX2kGKf9PDTmRTsXPB7LxUwQWPRQHXWp9JQBKYQjptq2ctKVykSNR8iKmx12J2D8BivTFk";
const s3 =
  "Y9b2JhE6JpEQqCBJMCfp2jqpQz8vRq8V1zSoqXUDAGxCaQac68D298WNLdsB1VibQoRHqx1ddDqWvPkcDCdoKgb";
/** More synthetic keys: seeded bytes in base58, 32 for an address and 64 for a signature. */
const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base58(bytes: number[]): string {
  let value = 0n;
  for (const byte of bytes) value = value * 256n + BigInt(byte);
  let text = "";
  while (value > 0n) {
    text = ALPHABET[Number(value % 58n)] + text;
    value /= 58n;
  }
  return text;
}
const seeded = (seed: number, length: number) =>
  base58(Array.from({ length }, (_, index) => (seed * 131 + index * 29 + 7) % 251 || 1));
const addresses = (seed: number) => seeded(seed + 1, 32);
const sig = (seed: number) => seeded(seed + 1001, 64);

const [a, b, c, d] = [A, B, C, D].map((key) => nodeId.wallet("solana", key)) as [
  string,
  string,
  string,
  string,
];
const [tx1, tx2, tx3] = [s1, s2, s3].map((signature) => nodeId.tx("solana", signature)) as [
  string,
  string,
  string,
];
const obs1 = nodeId.observation("OBS-001");
const obs2 = nodeId.observation("OBS-002");
const hyp = nodeId.hypothesis("HYP-001");
const walletNote = nodeId.note("entities/wallets/WAL-001.md");
const obsNote = nodeId.note("observations/OBS-001.md");

const files = [
  {
    path: "entities/wallets/WAL-001.md",
    content: `---\ntype: wallet\nid: WAL-001\naddress: ${A}\npublic_label: Launch desk\n---\n# WAL-001\n`,
  },
  {
    path: "observations/OBS-001.md",
    content: `---\ntype: observation\nid: OBS-001\nstatus: verified\nconfidence: high\nsupports:\n  - "[[HYP-001]]"\n---\n# OBS-001\n\n[[WAL-001]] funded the relay.\n`,
  },
  {
    path: "hypotheses/HYP-001.md",
    content: `---\ntype: hypothesis\nid: HYP-001\nstatus: open\nconfidence: 0.4\ncontradicts:\n  - "[[OBS-002]]"\n---\n# HYP-001\n`,
  },
  {
    path: "observations/OBS-002.md",
    content: "---\ntype: observation\nid: OBS-002\nstatus: draft\n---\n# OBS-002\n",
  },
  {
    path: "data/derived/transfers.csv",
    content: [
      "signature,block_time,from_address,to_address,lamports,fee_payer",
      `${s1},2026-06-01T00:00:00Z,${A},${B},5,${C}`,
      `${s2},2026-06-02T00:00:00Z,${B},${C},7,${B}`,
      `${s3},,${C},${D},9,${C}`,
    ].join("\n"),
  },
];

const index = buildIndex(files);
const api = createQueryApi(index);
const kinds = (edges: string[]) => edges.map((edge) => index.graph.getEdgeAttribute(edge, "kind"));
const ids = (result: { nodes: { id: string }[] }) => result.nodes.map((node) => node.id);

describe("neighbours", () => {
  it("walks both directions to the depth asked, start first, then by depth and id", () => {
    const one = api.neighbours(b);
    // B paid the fee for its own day-two transaction: the role runs to the transaction.
    expect(one.nodes).toEqual([
      { id: b, depth: 0 },
      ...[a, c, tx2].sort().map((id) => ({ id, depth: 1 })),
    ]);
    expect(kinds(one.edges).sort()).toEqual(["funds", "funds", "pays-fee-for"]);
    const two = api.neighbours(b, { depth: 2 });
    expect(ids(two)).toEqual([b, ...[a, c, tx2].sort(), ...[walletNote, d, tx1, tx3].sort()]);
    expect(two.nodes.at(-1)?.depth).toBe(2);
    // C paid for A's transfer, which links C to that transaction, never to A.
    expect(kinds(api.neighbours(a, { depth: 1 }).edges).sort()).toEqual(["funds", "wikilink"]);
    expect(kinds(api.neighbours(a, { depth: 2 }).edges)).toContain("funds");
  });

  it("filters by edge kind", () => {
    const funds = api.neighbours(a, { depth: 3, kinds: ["funds"] });
    expect(ids(funds)).toEqual([a, b, c, d]);
    expect(new Set(kinds(funds.edges))).toEqual(new Set(["funds"]));
  });

  it("filters by tier", () => {
    const hypothesis = api.neighbours(hyp, { tiers: ["hypothesis"] });
    expect(ids(hypothesis)).toEqual([hyp, obs2]);
    expect(kinds(hypothesis.edges)).toEqual(["contradicts"]);
    expect(ids(api.neighbours(hyp, { tiers: ["derived"] }))).toEqual([hyp]);
  });

  it("tells a transfer with no signature apart from an observed one", () => {
    const table = (signature: string) =>
      buildIndex([
        {
          path: "transfers.csv",
          content: [
            "signature,from_address,to_address,kind,lamports",
            `${signature},${A},${B},transfer,5`,
            `${signature},${A},${C},cosign,`,
          ].join("\n"),
        },
      ]);
    const kindsOf = (from: ReturnType<typeof table>, tier: Standing) =>
      createQueryApi(from)
        .neighbours(a, { tiers: [tier] })
        .edges.map((id) => from.graph.getEdgeAttribute(id, "kind"))
        .sort();
    expect(kindsOf(table(""), "reported")).toEqual(["cosigns", "funds"]);
    expect(kindsOf(table(""), "observed")).toEqual([]);
    expect(kindsOf(table(s1), "reported")).toEqual([]);
    expect(kindsOf(table(s1), "observed")).toEqual(["cosigns", "funds"]);
    // Only what is observed is reported: a weaker tier keeps its own name.
    const [edge] = table("").graph.mapEdges((_, each) => each);
    expect(standingOf({ ...edge, tier: "hypothesis" } as GraphEdge)).toBe("hypothesis");
  });

  it("compares a numeric minimum with numbers only, and counts the words it can't judge", () => {
    const numeric = api.neighbours(hyp, { minConfidence: 0.3 });
    expect(kinds(numeric.edges).sort()).toEqual(["contradicts", "wikilink"]);
    expect(numeric.hidden).toEqual({ confidence: 1, undated: 0 });
    expect(kinds(api.neighbours(hyp, { minConfidence: 0.5 }).edges)).toEqual(["wikilink"]);
  });

  it("compares a word with words only (low < medium < high), and counts the numbers", () => {
    const high = api.neighbours(hyp, { minConfidence: "high" });
    expect(kinds(high.edges)).toEqual(["supports"]);
    expect(high.hidden).toEqual({ confidence: 2, undated: 0 });
    expect(kinds(api.neighbours(hyp, { minConfidence: "medium" }).edges)).toEqual(["supports"]);
  });

  it("keeps transfers inside a time window, counts the undated ones, and passes other edges", () => {
    const day1 = api.neighbours(c, {
      depth: 3,
      timeWindow: { from: "2026-06-01T00:00:00Z", to: "2026-06-01T23:59:59Z" },
    });
    // From C: the day-one transaction it paid for. The day-two transfer is outside the window;
    // the undated transfer and the fee C paid for it can't be placed and are counted.
    expect(day1.nodes).toEqual([
      { id: c, depth: 0 },
      { id: tx1, depth: 1 },
    ]);
    expect(kinds(day1.edges)).toEqual(["pays-fee-for"]);
    expect(day1.hidden).toEqual({ confidence: 0, undated: 2 });
    const open = api.neighbours(b, { timeWindow: { from: "2026-06-02T00:00:00Z" } });
    expect(ids(open)).toEqual([b, ...[c, tx2].sort()]);
    expect(
      api.neighbours(walletNote, { timeWindow: { to: "2000-01-01T00:00:00Z" } }).edges,
    ).toHaveLength(2);
  });

  it("keeps a transfer known only by its day in any window that touches the day", () => {
    const row = (day: string) => `${s1},${day},${A},${B},5`;
    const read = (day: string) =>
      createQueryApi(
        buildIndex([
          {
            path: "data/derived/days.csv",
            content: `signature,block_time,from_address,to_address,lamports\n${row(day)}`,
          },
        ]),
      );
    const within = (from: string, to: string) =>
      read("2026-06-01").neighbours(a, { timeWindow: { from, to } }).edges.length;
    expect(within("2026-06-01T09:00:00Z", "2026-06-01T10:00:00Z")).toBe(1);
    // Midnight on the first in WAT, and an hour before it.
    expect(within("2026-05-31T22:30:00Z", "2026-05-31T23:00:00Z")).toBe(1);
    expect(within("2026-05-31T21:00:00Z", "2026-05-31T22:59:59Z")).toBe(0);
    expect(within("2026-06-02T00:00:00Z", "2026-06-03T00:00:00Z")).toBe(0);
    // A column that names its zone gives that zone's day.
    const wat = createQueryApi(
      buildIndex([
        {
          path: "edges.csv",
          content: `source,target,kind,sol,date_wat\n${A},${B},transfer,1,2026-06-01`,
        },
      ]),
    );
    const late = { timeWindow: { from: "2026-06-01T23:00:00Z", to: "2026-06-01T23:59:00Z" } };
    expect(wat.neighbours(a, late).edges).toHaveLength(0);
    expect(within(late.timeWindow.from, late.timeWindow.to)).toBe(1);
    // No such day: undated, and counted as such.
    const none = read("2026-02-30").neighbours(a, { timeWindow: { from: "2026-01-01T00:00:00Z" } });
    expect(none.hidden.undated).toBeGreaterThan(0);
  });

  it("compares times below the millisecond", () => {
    const precise = createQueryApi(
      buildIndex([
        {
          path: "data/derived/precise.csv",
          content: [
            "signature,block_time,from_address,to_address,lamports",
            `${s1},2026-06-01T00:00:00.000900Z,${A},${B},5`,
          ].join("\n"),
        },
      ]),
    );
    const before = precise.neighbours(a, { timeWindow: { to: "2026-06-01T00:00:00.000100Z" } });
    expect(before.edges).toEqual([]);
    const after = precise.neighbours(a, { timeWindow: { to: "2026-06-01T00:00:00.0009Z" } });
    expect(after.edges).toHaveLength(1);
    const from = precise.neighbours(a, { timeWindow: { from: "2026-06-01T00:00:00.000901Z" } });
    expect(from.edges).toEqual([]);
  });

  it("is empty for a node that isn't there", () => {
    expect(api.neighbours("wallet:solana:nowhere")).toEqual({
      nodes: [],
      edges: [],
      hidden: { confidence: 0, undated: 0 },
      truncated: false,
    });
  });
});

describe("a capped neighbourhood", () => {
  // A hub paying twenty wallets, one row each; the first wallet passes money on to a second hub,
  // which pays fifteen more and pays the first hub back.
  const hub = addresses(0);
  const paid = Array.from({ length: 20 }, (_, index) => addresses(index + 1));
  const onward = addresses(30);
  const rows = [
    ...paid.map((wallet, index) => `${sig(index)},2026-06-01T00:00:00Z,${hub},${wallet},1`),
    `${sig(40)},2026-06-02T00:00:00Z,${paid[0]},${onward},1`,
    `${sig(41)},2026-06-03T00:00:00Z,${onward},${hub},1`,
    ...Array.from(
      { length: 15 },
      (_, index) => `${sig(50 + index)},2026-06-04T00:00:00Z,${onward},${addresses(50 + index)},1`,
    ),
  ];
  const table = {
    path: "data/derived/hub.csv",
    content: ["signature,block_time,from_address,to_address,lamports", ...rows].join("\n"),
  };
  const capped = createQueryApi(buildIndex([table]));
  const [h, w1, x] = [hub, paid[0] as string, onward].map((key) =>
    nodeId.wallet("solana", key),
  ) as [string, string, string];
  const lines = (result: { edges: string[] }, graph = buildIndex([table]).graph) =>
    result.edges.map((edge) => graph.getEdgeAttribute(edge, "source").line).sort((p, q) => p - q);

  it("keeps the nearest ring first, then edges in written order, and says it stopped", () => {
    const four = capped.neighbours(h, { depth: 2, limit: 4 });
    expect(four.truncated).toBe(true);
    expect(lines(four)).toEqual([2, 3, 4, 5]);
    expect(four.nodes).toHaveLength(5);
    // Room for the whole first ring and nothing more: the onward edges are left out, and said so.
    expect(capped.neighbours(h, { depth: 2, limit: 21 }).truncated).toBe(true);
    const all = capped.neighbours(h, { depth: 2, limit: 37 });
    expect(all.truncated).toBe(false);
    expect(all).toEqual(capped.neighbours(h, { depth: 2 }));
  });

  it("gives the same answer from an index built another way and kept up to date", () => {
    const incremental = createIncrementalIndex([{ path: "notes/a.md", content: "# A\n" }]);
    incremental.apply([{ type: "added", path: table.path, content: table.content }]);
    incremental.apply([{ type: "changed", path: "notes/a.md", content: "# A again\n" }]);
    const live = createQueryApi(incremental.index);
    for (const limit of [1, 4, 13, 21, 30])
      expect(live.neighbours(h, { depth: 2, limit })).toEqual(
        capped.neighbours(h, { depth: 2, limit }),
      );
  });

  it("keeps written order across a whole ring, not node by node", () => {
    const notes = createQueryApi(
      buildIndex([
        { path: "Root.md", content: "[[A]] [[B]]\n" },
        { path: "A.md", content: "" },
        { path: "B.md", content: "" },
        { path: "C.md", content: "[[B]]\n" },
        { path: "Z.md", content: "[[A]]\n" },
      ]),
    );
    const three = notes.neighbours("note:Root.md", { depth: 2, limit: 3 });
    expect(three.truncated).toBe(true);
    expect(three.nodes.map((node) => node.id)).toEqual([
      "note:Root.md",
      "note:A.md",
      "note:B.md",
      "note:C.md",
    ]);
  });

  it("finds the edge between two hubs on the last ring", () => {
    const near = capped.neighbours(w1);
    expect(near.nodes.map((node) => node.id).sort()).toEqual([h, w1, x].sort());
    expect(lines(near)).toEqual([2, 22, 23]);
  });
});

describe("path", () => {
  it("finds the fewest-edge path, following direction when asked", () => {
    expect(api.path(a, d, { kinds: ["funds"] }).path?.nodes).toEqual([a, b, c, d]);
    expect(api.path(d, a, { kinds: ["funds"], directed: true }).path).toBeNull();
    expect(api.path(d, a, { kinds: ["funds"] }).path?.nodes).toEqual([d, c, b, a]);
    // Through the transfers: a fee C paid for A is no shortcut from A to C.
    expect(api.path(obsNote, d).path?.nodes).toEqual([obsNote, walletNote, a, b, c, d]);
    expect(api.path(a, a)).toEqual({
      path: { nodes: [a], edges: [] },
      hidden: { confidence: 0, undated: 0 },
    });
  });

  it("applies the same filters, and is null when they cut the way", () => {
    const windowed = api.path(a, d, {
      kinds: ["funds"],
      timeWindow: { from: "2026-06-01T00:00:00Z" },
    });
    expect(windowed.path).toBeNull();
    // The way runs through the undated transfer: a null path says so.
    expect(windowed.hidden.undated).toBe(1);
    expect(api.path(obs1, obs2, { tiers: ["observed"] }).path).toBeNull();
    expect(api.path(obs1, obs2).path?.nodes).toEqual([obs1, hyp, obs2]);
  });

  it("counts the edges it couldn't judge, so no path isn't mistaken for no link", () => {
    const pair = createQueryApi(
      buildIndex([
        { path: "Root.md", content: "[[A]]\n" },
        { path: "A.md", content: "" },
      ]),
    );
    expect(pair.path("note:Root.md", "note:A.md", { minConfidence: "high" })).toEqual({
      path: null,
      hidden: { confidence: 1, undated: 0 },
    });
  });
});

describe("byKind, search and backlinks", () => {
  it("lists nodes or edges of one kind", () => {
    expect(api.byKind("wallet")).toEqual([a, b, c, d].sort());
    expect(api.byKind("funds")).toHaveLength(3);
    expect(api.byKind("derived-from")).toEqual([]);
  });

  it("finds nodes by label, id and key: exact first, then prefix, then anywhere", () => {
    // The record and its note are both called OBS-001: equal matches, in id order.
    expect(api.search("OBS-001").hits.map((hit) => hit.id)).toEqual([obsNote, obs1]);
    expect(api.search("wal-001").hits.map((hit) => hit.id)).toEqual([walletNote, a]);
    expect(api.search(A.slice(0, 6)).hits[0]?.id).toBe(a);
    expect(api.search(A.slice(10, 20)).hits.map((hit) => hit.id)).toContain(a);
    expect(api.search("obs-00").hits.map((hit) => hit.label)).toEqual([
      "OBS-001",
      "OBS-001",
      "OBS-002",
      "OBS-002",
    ]);
    expect(api.search("  ")).toEqual({ hits: [], truncated: false });
  });

  it("finds a node by its whole id", () => {
    expect(api.search(obs1).hits[0]?.id).toBe(obs1);
    expect(api.search(walletNote).hits[0]?.id).toBe(walletNote);
    expect(api.search(a).hits.map((hit) => hit.id)).toEqual([a]);
  });

  it("says when more nodes match than it returns", () => {
    expect(api.search("obs", { limit: 1 })).toMatchObject({ truncated: true });
    expect(api.search("obs", { limit: 1 }).hits).toHaveLength(1);
    expect(api.search("obs-00", { limit: 4 }).truncated).toBe(false);
    const many = createQueryApi(
      buildIndex(Array.from({ length: 51 }, (_, n) => ({ path: `Lead${n}.md`, content: "" }))),
    );
    expect(many.search("Lead").hits).toHaveLength(50);
    expect(many.search("Lead").truncated).toBe(true);
    expect(many.search("Lead", { limit: 51 }).truncated).toBe(false);
  });

  it("lists what one transaction did: its transfer and who paid its fee", () => {
    expect(kinds(api.inTransaction(s1)).sort()).toEqual(["funds", "pays-fee-for"]);
    const [moved] = api.inTransaction(s1).filter((edge) => kinds([edge])[0] === "funds");
    expect(index.graph.extremities(moved as string)).toEqual([a, b]);
    expect(api.inTransaction("nothing")).toEqual([]);
    expect(api.run({ type: "inTransaction", signature: s3 })).toEqual(api.inTransaction(s3));
  });

  it("lists the edges that end at a node", () => {
    expect(kinds(api.backlinks(hyp)).sort()).toEqual(["contradicts", "supports", "wikilink"]);
    expect(api.backlinks("note:nowhere.md")).toEqual([]);
  });

  it("runs a query written as data, as the agent harness and saved queries will", () => {
    expect(api.run({ type: "neighbours", id: b, kinds: ["funds"] })).toEqual(
      api.neighbours(b, { kinds: ["funds"] }),
    );
    expect(api.run({ type: "path", from: a, to: d, kinds: ["funds"] })).toEqual(
      api.path(a, d, { kinds: ["funds"] }),
    );
    expect(api.run({ type: "byKind", kind: "tx" })).toEqual(api.byKind("tx"));
    expect(api.run({ type: "search", text: "OBS" })).toEqual(api.search("OBS"));
    expect(api.run({ type: "backlinks", id: hyp })).toEqual(api.backlinks(hyp));
    expect(api.run({ type: "unresolved" })).toEqual(api.unresolved());
  });
});

describe("subscribe", () => {
  const live = () => {
    const incremental = createIncrementalIndex(files);
    const queries = createQueryApi(incremental.index);
    return {
      queries,
      graph: incremental.index.graph,
      apply: (changes: Parameters<typeof incremental.apply>[0]) =>
        queries.changed(incremental.apply(changes)),
    };
  };

  it("answers now, then once per batch that touches the answer, however many files", () => {
    const { queries, apply } = live();
    const calls: number[] = [];
    queries.subscribe({ type: "neighbours", id: hyp }, (result) => calls.push(result.nodes.length));
    expect(calls).toEqual([4]);
    apply([
      {
        type: "added",
        path: "observations/OBS-003.md",
        content: '---\ntype: observation\nid: OBS-003\nsupports:\n  - "[[HYP-001]]"\n---\n',
      },
      {
        type: "added",
        path: "observations/OBS-004.md",
        content: '---\ntype: observation\nid: OBS-004\nsupports:\n  - "[[HYP-001]]"\n---\n',
      },
      { type: "added", path: "notes/c.md", content: "# C\n\n[[HYP-001]]\n" },
    ]);
    expect(calls).toEqual([4, 7]);
  });

  it("stays quiet for a change elsewhere and for a file saved unchanged", () => {
    const { queries, apply } = live();
    let calls = 0;
    queries.subscribe({ type: "neighbours", id: hyp }, () => calls++);
    apply([{ type: "added", path: "notes/far.md", content: "# Far\n\n[[nowhere]]\n" }]);
    apply([{ type: "changed", path: files[2]?.path ?? "", content: files[2]?.content ?? "" }]);
    expect(calls).toBe(1);
  });

  it("fires when something in the answer changes, even if the ids don't", () => {
    const { queries, graph, apply } = live();
    const labels: string[] = [];
    queries.subscribe({ type: "neighbours", id: a }, (result) =>
      labels.push(result.nodes.map((node) => graph.getNodeAttribute(node.id, "label")).join(" ")),
    );
    apply([
      {
        type: "changed",
        path: "entities/wallets/WAL-001.md",
        content: `---\ntype: wallet\nid: WAL-007\naddress: ${A}\n---\n# WAL-007\n`,
      },
    ]);
    expect(labels).toHaveLength(2);
    expect(labels[1]).toContain("WAL-007");
  });

  it("fires when an edge it left out or cut off goes, since the gap it reported closes", () => {
    const start = [
      { path: "Root.md", content: "" },
      { path: "A.md", content: "[[Root]]\n" },
      { path: "B.md", content: "[[Root]]\n" },
    ];
    for (const options of [{ limit: 1 }, { minConfidence: "high" as const }]) {
      const incremental = createIncrementalIndex(start);
      const queries = createQueryApi(incremental.index);
      const seen: { truncated: boolean; hidden: number }[] = [];
      queries.subscribe({ type: "neighbours", id: "note:Root.md", ...options }, (result) =>
        seen.push({ truncated: result.truncated, hidden: result.hidden.confidence }),
      );
      queries.changed(incremental.apply([{ type: "removed", path: "B.md" }]));
      expect(seen).toHaveLength(2);
      expect(seen[1]).toEqual({
        truncated: false,
        hidden: "limit" in options ? 0 : 1,
      });
    }
  });

  it("keeps a path, a kind list and a search current, and stops when asked", () => {
    const { queries, apply } = live();
    const paths: (string[] | undefined)[] = [];
    const wallets: number[] = [];
    const hits: number[] = [];
    queries.subscribe({ type: "path", from: a, to: d, kinds: ["funds"] }, (result) =>
      paths.push(result.path?.nodes),
    );
    queries.subscribe({ type: "byKind", kind: "wallet" }, (result) => wallets.push(result.length));
    const stop = queries.subscribe({ type: "search", text: "OBS" }, (result) =>
      hits.push(result.hits.length),
    );
    apply([
      {
        type: "added",
        path: "data/derived/shortcut.csv",
        content: `signature,block_time,from_address,to_address,lamports\n${s3},2026-06-03T00:00:00Z,${A},${D},1\n`,
      },
    ]);
    expect(paths).toEqual([
      [a, b, c, d],
      [a, d],
    ]);
    // No wallet was added, but each one the list names was seen again: the list's views redraw.
    expect(wallets).toEqual([4, 4]);
    stop();
    apply([
      {
        type: "added",
        path: "observations/OBS-009.md",
        content: "---\ntype: observation\nid: OBS-009\n---\n",
      },
    ]);
    expect(hits).toEqual([hits[0]]);
    expect(wallets).toEqual([4, 4]);
  });
});
