import { describe, expect, it } from "vitest";
import { buildIndex, type CoverageRecord, evidenceQuery, nodeId } from "../src";

// BW-05-14: evidence answers say what they covered (ADR-032). Keys are synthetic.

const S1 =
  "2UrPAcs6DjVDJ25qB65sKnZRbfbYw8k8SdwcxPV6VYuGCGs2J1KXT22Za82pFPR7xNGjqKPGGNFJwQetxxFrmJUn";
const S2 =
  "6ZkzLsE3BTYxjSu23bX2kGKf9PDTmRTsXPB7LxUwQWPRQHXWp9JQBKYQjptq2ctKVykSNR8iKmx12J2D8BivTFk";
const S3 =
  "Y9b2JhE6JpEQqCBJMCfp2jqpQz8vRq8V1zSoqXUDAGxCaQac68D298WNLdsB1VibQoRHqx1ddDqWvPkcDCdoKgb";
const A = "6fc6XBh5fpoFXDAwvMPakBt8w9U13L7VxrSce2uFpi39";
const B = "2b5NhFxybtLo5w4mPEqbx5CsfrA861cBYumvWnJ2uCoo";
const C = "7biWg5uJmRLzerGHEz8tFd74uaMrNBf2MTeea6g6Cd9o";
const w = (address: string) => nodeId.wallet("solana", address);

const table = [
  "signature,block_time,from_address,to_address,lamports,instruction,network",
  `${S1},2026-07-01T02:00:00Z,${A},${B},2500000000,0,mainnet-beta`,
  `${S2},2026-07-02T02:00:00Z,${B},${C},1000000000,0,mainnet-beta`,
  // Undated: no block time.
  `${S3},,${A},${C},7,0,mainnet-beta`,
  // A row the index can't read.
  `${S3},2026-07-02T03:00:00Z,${A},${C},1.5,1,mainnet-beta`,
].join("\n");
const index = buildIndex([{ path: "transfers/all.csv", content: table }]);

const covered = (address: string, from: string, to: string): CoverageRecord => ({
  version: 1,
  method: "getSignaturesForAddress",
  network: "mainnet-beta",
  provider: "public-rpc",
  scope: { accounts: [address], tokenAccounts: "excluded" },
  interval: { unit: "time", from, to },
  commitment: "finalized",
  pagination: "complete",
  skipped: [],
  receipts: [],
});
const window = { from: "2026-07-01T00:00:00Z", to: "2026-07-04T00:00:00Z" };
const full = [A, B, C].map((address) => covered(address, window.from, window.to));

describe("evidence queries", () => {
  it("find a funds path and say it was covered", async () => {
    const answer = await evidenceQuery(index, {
      predicate: { type: "path", from: w(A), to: w(C) },
      network: "mainnet-beta",
      window,
      coverage: full,
    });
    expect(answer.path).toEqual([w(A), w(B), w(C)]);
    expect(answer.status).toBe("complete");
    expect(answer.coverage.state).toBe("complete");
    expect(answer.total).toBe("3500000000");
  });

  it("tell missing history, skipped rows, undated transfers and a stopped run apart", async () => {
    const answer = await evidenceQuery(index, {
      predicate: { type: "transfers", wallet: w(A) },
      network: "mainnet-beta",
      window,
      // A's history has a hole from the 2nd to the 3rd.
      coverage: [
        covered(A, "2026-07-01T00:00:00Z", "2026-07-02T00:00:00Z"),
        covered(A, "2026-07-03T00:00:00Z", "2026-07-04T00:00:00Z"),
      ],
    });
    expect(answer.coverage.gaps).toEqual([
      { wallet: w(A), kind: "missing", from: "2026-07-02T00:00:00Z", to: "2026-07-03T00:00:00Z" },
    ]);
    expect(answer.excluded.undated).toBe(1);
    expect(answer.excluded.skippedRows).toEqual([
      { reason: "lamports must be a whole number", count: 1 },
    ]);
    expect(answer.stopped).toBeNull();

    const stopped = await evidenceQuery(index, {
      predicate: { type: "path", from: w(A), to: w(C) },
      window,
      coverage: full,
      budget: { edges: 1 },
    });
    expect(stopped.status).toBe("partial");
    expect(stopped.stopped).toEqual({ reason: "budget", examined: 1 });
    expect(stopped.path).toBeNull();
    expect(stopped.summary).toMatch(/^No path found before the run stopped at its budget/);
  });

  it("tell a confidence it couldn't judge apart from a failed one", async () => {
    const answer = await evidenceQuery(index, {
      predicate: { type: "transfers", wallet: w(B) },
      minConfidence: "high",
      coverage: full,
    });
    // Table rows carry confidence 1, a number: a word can't be compared with it.
    expect(answer.excluded.confidence).toBe(2);
    expect(answer.matched).toEqual([]);
  });

  it("say within what there is no path, and that unknown coverage is unknown", async () => {
    const answer = await evidenceQuery(index, {
      predicate: { type: "path", from: w(C), to: w(A) },
      network: "mainnet-beta",
      window,
      coverage: [],
    });
    expect(answer.path).toBeNull();
    expect(answer.coverage.state).toBe("unknown");
    expect(answer.summary).toBe(
      "No path on mainnet-beta, from 2026-07-01T00:00:00Z to 2026-07-04T00:00:00Z, over funds edges, coverage unknown (1 gap); left out: 1 unread rows.",
    );
  });

  it("never match a transfer that names no transaction, and say how many there are", async () => {
    // B paid C on record; A paid B by a row nobody can check.
    const reported = buildIndex([
      {
        path: "transfers/all.csv",
        content: [
          "signature,block_time,from_address,to_address,lamports",
          `,2026-07-01T02:00:00Z,${A},${B},2500000000`,
          `,,${A},${B},1`,
          `${S2},2026-07-02T02:00:00Z,${B},${C},1000000000`,
        ].join("\n"),
      },
    ]);
    const ask = (predicate: Parameters<typeof evidenceQuery>[1]["predicate"]) =>
      evidenceQuery(reported, { predicate, window, coverage: full });
    const path = await ask({ type: "path", from: w(A), to: w(C) });
    expect(path.path).toBeNull();
    expect(path.excluded.reported).toBe(2);
    const transfers = await ask({ type: "transfers", wallet: w(B) });
    expect(transfers.matched).toHaveLength(1);
    expect(transfers.total).toBe("1000000000");
    // One with no date either is counted once, as reported.
    expect(transfers.excluded).toMatchObject({ reported: 2, undated: 0 });
    expect(transfers.summary).toContain("left out: 2 reported with no signature");
  });

  it("leave other networks out, and count them", async () => {
    const answer = await evidenceQuery(index, {
      predicate: { type: "transfers", wallet: w(A) },
      network: "devnet",
      coverage: [],
    });
    expect(answer.matched).toEqual([]);
    expect(answer.excluded.network).toBe(2);
  });

  it("give the same result and digest whatever the display limit", async () => {
    const ask = (limit: number) =>
      evidenceQuery(index, {
        predicate: { type: "transfers", wallet: w(A) },
        coverage: full,
        display: { limit },
      });
    const [one, many] = await Promise.all([ask(1), ask(1000)]);
    expect(one.shown).toHaveLength(1);
    expect(many.shown).toHaveLength(2);
    expect(one.matched).toEqual(many.matched);
    expect(one.digest).toBe(many.digest);
  });
});
