import { buildIndex, createQueryApi, type GraphEdge, nodeId } from "@burn/case-model";
import { describe, expect, it } from "vitest";
import {
  ADVERSARIAL,
  type AdversarialExpected,
  expectedJson,
  generateAdversarial,
  type WalletName,
} from "../scripts/adversarial";

// BW-05-10: the adversarial case. The golden file holds the answers; the knowledge graph must
// reach the same ones from the files. The Rust core and the M6 views test against the same file.

const generated = generateAdversarial(1);
const { expected } = generated;
const index = buildIndex(generated.files);
const api = createQueryApi(index);
const wallet = (name: WalletName) => nodeId.wallet("solana", expected.wallets[name]);
const nameOf = new Map(
  Object.entries(expected.wallets).map(([name, address]) => [
    nodeId.wallet("solana", address),
    name,
  ]),
);
const edges = (kinds: GraphEdge["kind"][]) =>
  index.graph
    .mapEdges((_, attributes) => attributes)
    .filter((edge) => kinds.includes(edge.kind))
    .map((edge) => edge as GraphEdge);
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

describe("the adversarial case", () => {
  it("gives the same bytes for the same seed, and different ones for another", () => {
    const again = generateAdversarial(1);
    expect(again.files).toEqual(generated.files);
    expect(expectedJson(again.expected)).toBe(expectedJson(expected));
    expect(generateAdversarial(2).expected.wallets.ALICE).not.toBe(expected.wallets.ALICE);
  });

  it("states its answers in the golden file", async () => {
    await expect(expectedJson(expected)).toMatchFileSnapshot(
      "./__golden__/adversarial-expected.json",
    );
  });

  it("reads without problems", () => {
    expect(index.problems).toEqual([]);
  });

  it("has a funds edge per transfer row: identical legs twice, the noted transfer once", () => {
    const funds = edges(["funds"])
      .filter((edge) => edge.kind === "funds")
      .map((edge) => ({
        from: nameOf.get(edge.from),
        to: nameOf.get(edge.to),
        tx: edge.kind === "funds" ? edge.tx : null,
        lamports: edge.kind === "funds" ? String(edge.amount.units) : "",
      }));
    const sorted = (list: AdversarialExpected["funds"] | typeof funds) =>
      [...list].sort(
        (a, b) =>
          byText(a.tx ?? "", b.tx ?? "") ||
          byText(a.from ?? "", b.from ?? "") ||
          byText(a.to ?? "", b.to ?? ""),
      );
    expect(sorted(funds)).toEqual(sorted(expected.funds));
  });

  it("keeps the two identical legs two transfers, each with its own identity", () => {
    const legs = edges(["funds"]).filter(
      (edge) => edge.kind === "funds" && edge.tx === expected.transactions["T5-identical-legs"],
    );
    expect(legs).toHaveLength(2);
    const identities = legs.map((edge) => (edge.kind === "funds" ? edge.transfer : undefined));
    expect(new Set(identities).size).toBe(2);
    // One file, no instruction positions: matched by value and occurrence (ADR-031's fallback).
    expect(legs.map((edge) => (edge.kind === "funds" ? edge.identity : undefined))).toEqual([
      "matched",
      "matched",
    ]);
  });

  it("reads each role as a role, from the wallet to its transaction", () => {
    const roles = edges(["pays-fee-for", "signs", "cosigns"])
      .map((edge) => ({
        kind: edge.kind,
        from: nameOf.get(edge.from),
        to: edge.kind === "cosigns" ? (nameOf.get(edge.to) ?? edge.to) : null,
        tx: "tx" in edge ? edge.tx : null,
      }))
      .sort(
        (a, b) =>
          byText(a.kind, b.kind) ||
          byText(a.tx ?? "", b.tx ?? "") ||
          byText(a.from ?? "", b.from ?? ""),
      );
    expect(roles).toEqual(expected.roles);
    for (const edge of edges(["pays-fee-for", "signs"]))
      expect(edge.to.startsWith("tx:solana:"), edge.id).toBe(true);
  });

  it("totals funds edges only", () => {
    const sums = new Map<string, { lamports: bigint; transfers: number }>();
    for (const edge of edges(["funds"])) {
      if (edge.kind !== "funds") continue;
      const key = `${nameOf.get(edge.from)}>${nameOf.get(edge.to)}`;
      const sum = sums.get(key) ?? { lamports: 0n, transfers: 0 };
      sum.lamports += edge.amount.units;
      sum.transfers += 1;
      sums.set(key, sum);
    }
    const totals = [...sums]
      .sort(([a], [b]) => byText(a, b))
      .map(([key, sum]) => {
        const [from, to] = key.split(">");
        return { from, to, lamports: String(sum.lamports), transfers: sum.transfers };
      });
    expect(totals).toEqual(expected.totals);
    // Nothing SPONSOR did is counted as funds.
    expect(totals.some((total) => total.from === "SPONSOR")).toBe(false);
  });

  it("finds no funds path where the traps would draw one", () => {
    for (const { from, to } of expected.exclusions) {
      const result = api.path(wallet(from), wallet(to), { directed: true, kinds: ["funds"] });
      expect(result.path, `${from} -> ${to}`).toBeNull();
    }
    // The genuine flow is there: FUNDER to ALICE to SINK.
    const genuine = api.path(wallet("FUNDER"), wallet("SINK"), {
      directed: true,
      kinds: ["funds"],
    });
    expect(genuine.path?.nodes).toEqual([wallet("FUNDER"), wallet("ALICE"), wallet("SINK")]);
    // Through the roles, SPONSOR does reach BOB: a link of some kind, never of funds.
    expect(api.path(wallet("SPONSOR"), wallet("BOB")).path).not.toBeNull();
  });

  it("records the contradiction between the two explanations", () => {
    const contradicts = edges(["contradicts"]).map((edge) => [edge.from, edge.to]);
    expect(contradicts).toEqual(
      expected.contradictions.map(({ from, to }) => [
        nodeId.observation(from),
        nodeId.observation(to),
      ]),
    );
  });

  it("leaves the missing interval empty and says it wasn't fetched", () => {
    const coverage = JSON.parse(
      generated.files.find((file) => file.path === "data/derived/coverage.json")?.content ?? "{}",
    ) as { wallet: string; fetched: { from: string; to: string }[] };
    const holes = coverage.fetched.slice(1).map((window, position) => ({
      wallet: "ALICE",
      from: coverage.fetched[position]?.to,
      to: window.from,
    }));
    expect(holes).toEqual(expected.missingIntervals);
    expect(coverage.fetched[0]?.from).toBe(
      new Date(ADVERSARIAL.start * 1000).toISOString().replace(".000Z", "Z"),
    );
    for (const { from, to } of expected.missingIntervals) {
      const inside = edges(["funds"]).filter(
        (edge) =>
          (edge.from === wallet("ALICE") || edge.to === wallet("ALICE")) &&
          edge.firstSeen !== null &&
          edge.firstSeen > from &&
          edge.firstSeen < to,
      );
      expect(inside).toEqual([]);
    }
  });
});
