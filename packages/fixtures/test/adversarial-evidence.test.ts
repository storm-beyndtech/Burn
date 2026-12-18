import { buildIndex, type CoverageRecord, evidenceQuery, nodeId } from "@burn/case-model";
import { describe, expect, it } from "vitest";
import { ADVERSARIAL, generateAdversarial, type WalletName } from "../scripts/adversarial";

// BW-05-14 on the adversarial case (BW-05-10): the evidence query reaches the golden answers and
// says what it covered. The case's coverage.json is turned into coverage records here.

const generated = generateAdversarial(1);
const { expected } = generated;
const index = buildIndex(generated.files);
const wallet = (name: WalletName) => nodeId.wallet("solana", expected.wallets[name]);
const iso = (seconds: number) => new Date(seconds * 1000).toISOString().replace(".000Z", "Z");
const window = { from: iso(ADVERSARIAL.start), to: iso(ADVERSARIAL.end) };

const fetched = JSON.parse(
  generated.files.find((file) => file.path === "data/derived/coverage.json")?.content ?? "{}",
) as { wallet: string; fetched: { from: string; to: string }[] };
const coverage: CoverageRecord[] = fetched.fetched.map(({ from, to }) => ({
  version: 1,
  method: "getSignaturesForAddress",
  network: "unknown",
  provider: "synthetic",
  scope: { accounts: [fetched.wallet], tokenAccounts: "excluded" },
  interval: { unit: "time", from, to },
  commitment: "finalized",
  pagination: "complete",
  skipped: [],
  receipts: [],
}));

describe("evidence queries on the adversarial case", () => {
  it("find no funds path where the traps would draw one, and say within what", async () => {
    for (const { from, to } of expected.exclusions) {
      const answer = await evidenceQuery(index, {
        predicate: { type: "path", from: wallet(from), to: wallet(to) },
        window,
        coverage,
      });
      expect(answer.path, `${from} -> ${to}`).toBeNull();
      expect(answer.status).toBe("complete");
      expect(answer.summary).toMatch(/^No path at any|^No path on any network, from /);
    }
  });

  it("list ALICE's missing interval and total her transfers from funds edges only", async () => {
    const answer = await evidenceQuery(index, {
      predicate: { type: "transfers", wallet: wallet("ALICE") },
      window,
      coverage,
    });
    const [missing] = expected.missingIntervals;
    expect(answer.coverage.gaps).toEqual([
      { wallet: wallet("ALICE"), kind: "missing", from: missing?.from, to: missing?.to },
    ]);
    expect(answer.coverage.state).toBe("incomplete");
    // In: FUNDER's 2.5 SOL. Out: 0.1 SOL to BOB and two 0.75 SOL legs to SINK.
    expect(answer.matched).toHaveLength(4);
    expect(answer.total).toBe(String(2_500_000_000n + 100_000_000n + 1_500_000_000n));
  });

  it("follow the genuine flow, and know nothing of wallets it has no coverage for", async () => {
    const answer = await evidenceQuery(index, {
      predicate: { type: "path", from: wallet("FUNDER"), to: wallet("SINK") },
      window,
      coverage,
    });
    expect(answer.path).toEqual([wallet("FUNDER"), wallet("ALICE"), wallet("SINK")]);
    expect(answer.coverage.state).toBe("unknown");
  });
});
