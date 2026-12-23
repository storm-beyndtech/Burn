import { describe, expect, it } from "vitest";
import {
  buildIndex,
  type CaseFile,
  type CaseIndex,
  createIncrementalIndex,
  createQueryApi,
  type GraphEdgeOf,
  transferDiagnostics,
} from "../src";

// BW-05-13: exact transfer identity and every sighting (ADR-032). Keys are synthetic.

const SIG =
  "2UrPAcs6DjVDJ25qB65sKnZRbfbYw8k8SdwcxPV6VYuGCGs2J1KXT22Za82pFPR7xNGjqKPGGNFJwQetxxFrmJUn";
const A = "6fc6XBh5fpoFXDAwvMPakBt8w9U13L7VxrSce2uFpi39";
const B = "2b5NhFxybtLo5w4mPEqbx5CsfrA861cBYumvWnJ2uCoo";
const C = "7biWg5uJmRLzerGHEz8tFd74uaMrNBf2MTeea6g6Cd9o";

const table = (rows: string[], columns = "") =>
  [`signature,from_address,to_address,lamports${columns}`, ...rows].join("\n");
const row = (to: string, lamports: string, extra = "") => `${SIG},${A},${to},${lamports}${extra}`;

const transfers = (index: CaseIndex) =>
  index.graph
    .mapEdges((_, edge) => edge)
    .filter((edge): edge is GraphEdgeOf<"funds"> => edge.kind === "funds")
    .sort((a, b) => ((a.transfer ?? "") < (b.transfer ?? "") ? -1 : 1));

/** The index both ways: built in one go, and updated file by file from nothing. */
function bothWays(files: CaseFile[]): CaseIndex {
  const full = buildIndex(files);
  const incremental = createIncrementalIndex([]);
  incremental.apply(files.map((file) => ({ type: "added", ...file })));
  expect(transfers(incremental.index)).toEqual(transfers(full));
  return full;
}

describe("transfer identity", () => {
  it("keeps two identical legs two transfers, and a row with no position makes no third", () => {
    const index = bothWays([
      {
        path: "transfers/sig.csv",
        content: table([row(B, "5", ",2.0"), row(B, "5", ",2.1")], ",instruction"),
      },
      { path: "data/export.csv", content: table([row(B, "5")]) },
    ]);
    const list = transfers(index);
    expect(list.map((edge) => [edge.transfer, edge.identity])).toEqual([
      [`solana:unknown:${SIG}:2.0`, "exact"],
      [`solana:unknown:${SIG}:2.1`, "exact"],
    ]);
    // The export's row can't say which leg it is: it's an ambiguous sighting of both.
    for (const edge of list)
      expect(edge.sightings?.map((s) => [s.file, s.match])).toEqual([
        ["transfers/sig.csv", "exact"],
        ["data/export.csv", "ambiguous"],
      ]);
    expect(transferDiagnostics(index.graph).ambiguous).toEqual(["data/export.csv:2"]);
  });

  it("attaches a row with no position when exactly one transfer matches", () => {
    const index = bothWays([
      {
        path: "transfers/sig.csv",
        content: table([row(B, "5", ",0"), row(C, "9", ",1")], ",instruction"),
      },
      { path: "data/export.csv", content: table([row(C, "9")]) },
    ]);
    const toC = transfers(index).find((edge) => edge.position === "1");
    expect(toC?.sightings?.map((s) => s.match)).toEqual(["exact", "value"]);
  });

  it("matches partial exports in different orders, and says when it can't tell how many", () => {
    const index = bothWays([
      { path: "exports/a.csv", content: table([row(B, "5"), row(B, "5"), row(C, "9")]) },
      { path: "exports/b.csv", content: table([row(C, "9"), row(B, "5")]) },
    ]);
    const list = transfers(index);
    const toB = list.filter((edge) => edge.to.endsWith(B));
    const toC = list.filter((edge) => edge.to.endsWith(C));
    // a.csv has two of the B rows, b.csv one: two transfers kept, both uncertain.
    expect(toB.map((edge) => edge.identity)).toEqual(["uncertain", "uncertain"]);
    expect(toB.map((edge) => edge.sightings?.length)).toEqual([2, 1]);
    // Both files agree on one C row, read in a different order.
    expect(toC).toHaveLength(1);
    expect(toC[0]?.identity).toBe("matched");
    expect(toC[0]?.sightings?.map((s) => s.file)).toEqual(["exports/a.csv", "exports/b.csv"]);
    expect(transferDiagnostics(index.graph).uncertain).toHaveLength(2);
  });

  it("reports the same position with different values as a conflict, keeping both", () => {
    const index = bothWays([
      { path: "transfers/a.csv", content: table([row(B, "5", ",3")], ",instruction") },
      { path: "transfers/b.csv", content: table([row(B, "6", ",3")], ",instruction") },
    ]);
    const list = transfers(index);
    expect(list.map((edge) => [edge.amount.units, edge.identity])).toEqual([
      [5n, "conflict"],
      [6n, "conflict"],
    ]);
    expect(transferDiagnostics(index.graph).conflicts).toEqual([`solana:unknown:${SIG}:3`]);
  });

  it("keeps a transfer's identity when the file it was first read from is deleted", () => {
    const files = [
      { path: "exports/a.csv", content: table([row(B, "5", ",0")], ",instruction") },
      { path: "exports/b.csv", content: table([row(B, "5", ",0")], ",instruction") },
    ];
    const incremental = createIncrementalIndex(files);
    const [before] = transfers(incremental.index);
    expect(before?.source.file).toBe("exports/a.csv");
    incremental.apply([{ type: "removed", path: "exports/a.csv" }]);
    const [after] = transfers(incremental.index);
    expect(after?.source.file).toBe("exports/b.csv");
    expect(after?.transfer).toBe(before?.transfer);
    expect(after?.sightings?.map((s) => s.file)).toEqual(["exports/b.csv"]);
    expect(transfers(incremental.index)).toEqual(transfers(buildIndex(files.slice(1))));
  });

  it("never merges the same signature on two networks", () => {
    const index = bothWays([
      {
        path: "mainnet.csv",
        content: table([row(B, "5", ",0,mainnet-beta")], ",instruction,network"),
      },
      { path: "devnet.csv", content: table([row(B, "5", ",0,devnet")], ",instruction,network") },
    ]);
    expect(transfers(index).map((edge) => edge.transfer)).toEqual([
      `solana:devnet:${SIG}:0`,
      `solana:mainnet-beta:${SIG}:0`,
    ]);
    expect(transferDiagnostics(index.graph).networks).toEqual(["devnet", "mainnet-beta"]);
  });

  it("reports a position it can't read, and reads the row without one", () => {
    const index = buildIndex([
      { path: "t.csv", content: table([row(B, "5", ",2/1")], ",instruction") },
    ]);
    expect(index.problems.map((p) => p.message)).toEqual([
      "instruction position is not <outer> or <outer>.<inner> (and a whole-number leg)",
    ]);
    expect(transfers(index)[0]?.identity).toBe("matched");
  });

  it("puts a leg after the position", () => {
    const index = buildIndex([
      { path: "t.csv", content: table([row(B, "5", ",4.2,1")], ",instruction,leg") },
    ]);
    expect(transfers(index)[0]?.position).toBe("4.2#1");
  });
});

describe("transfer identity in a live view", () => {
  const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  /** Base58 of `size` bytes, each `seed`: synthetic keys that decode to the right length. */
  const key = (size: number, seed: number) => {
    let value = 0n;
    for (let i = 0; i < size; i++) value = value * 256n + BigInt(seed);
    let text = "";
    while (value > 0n) {
      text = ALPHABET[Number(value % 58n)] + text;
      value /= 58n;
    }
    return text;
  };

  it("keeps a capped hub view right when only the transfers' sightings change", () => {
    // A hub paying 40 wallets, one transaction each: more edges than the view has room for, so
    // the view reads the hub's edges in written order from the query layer's cache.
    const hub = key(32, 1);
    const legs = Array.from({ length: 40 }, (_, i) => ({
      sig: key(64, i + 2),
      to: key(32, i + 2),
    }));
    const rows = (position: boolean) =>
      legs.map(({ sig, to }) => `${sig},${hub},${to},5${position ? ",0" : ""}`);
    const exported: CaseFile = { path: "data/export.csv", content: table(rows(false)) };
    const incremental = createIncrementalIndex([
      { path: "transfers/all.csv", content: table(rows(true), ",instruction") },
      exported,
    ]);
    const { index } = incremental;
    const queries = createQueryApi(index);
    const view = {
      type: "neighbours" as const,
      id: `wallet:${hub}`,
      limit: 10,
      kinds: ["funds" as const],
    };
    const answers: unknown[] = [];
    queries.subscribe(view, (answer) => answers.push(answer));
    const sightings = () => transfers(index).map((edge) => edge.sightings?.length);
    expect(sightings()).toEqual(Array(40).fill(2));

    // Removing the export changes every transfer's sightings, and no edge's place.
    const removed = incremental.apply([{ type: "removed", path: exported.path }]);
    expect(removed.edges.changed).toHaveLength(40);
    expect(removed.edges.added.length + removed.edges.removed.length).toBe(0);
    queries.changed(removed);
    expect(sightings()).toEqual(Array(40).fill(1));
    expect(answers.at(-1)).toEqual(createQueryApi(index).neighbours(view.id, view));

    // And back: the cache still answers as a fresh query does.
    queries.changed(incremental.apply([{ type: "added", ...exported }]));
    expect(sightings()).toEqual(Array(40).fill(2));
    expect(createQueryApi(index).neighbours(view.id, view)).toEqual(
      queries.neighbours(view.id, view),
    );
  });
});
