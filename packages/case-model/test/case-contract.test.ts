// biome-ignore-all lint/style/noNonNullAssertion: ported unchanged from the replay (ADR-027, BW-04-03; docs/intake/preview-evidence-contract.md), with the assertions the strict compiler options need.
import { describe, expect, it } from "vitest";
import type { CaseDomain, CaseSource, InvestigationCase } from "../src/model/case-model";
import { isCorroborated, lineageOf } from "../src/model/lineage";
import financialExploit from "./fixtures/financial-exploit-case.json";
import marketOperator from "./fixtures/market-operator-case.json";

// The shared evidence contract, checked against real cases rather than mocks: one per domain.
// The same checks run on every case; each case adds the regression it must never lose.
const CASES = [marketOperator, financialExploit] as unknown as InvestigationCase[];
const sourcesOf = (record: InvestigationCase) =>
  new Map<string, CaseSource>(record.sources.map((source) => [source.id, source]));
const DOMAINS: CaseDomain[] = ["market-operator", "financial-exploit"];

describe.each(CASES.map((record) => [record.id, record] as const))(
  "evidence contract: %s",
  (_, record) => {
    const sources = sourcesOf(record);

    it("traces every claim to artifacts with identity and a recorded activity", () => {
      expect(DOMAINS).toContain(record.domain);
      const claims = [
        ...record.entities,
        ...record.relations,
        ...record.observations,
        ...record.hypotheses,
        ...record.threads,
      ];
      for (const claim of claims) {
        expect(claim.sourceIds.length, claim.id).toBeGreaterThan(0);
        for (const id of claim.sourceIds)
          expect(sources.has(id), `${claim.id} -> ${id}`).toBe(true);
      }
      for (const source of record.sources) {
        expect(source.sha256, source.id).toMatch(/^[0-9a-f]{64}$/);
        if (source.activity === "acquired")
          expect(source.method ?? source.note, source.id).toBeTruthy();
        for (const id of source.derivedFrom ?? [])
          expect(sources.has(id), `${source.id} <- ${id}`).toBe(true);
      }
    });

    it("gives every relationship group a count and a total", () => {
      for (const relation of record.relations.filter((item) => item.count !== undefined)) {
        expect(relation.count, relation.id).toBeGreaterThan(0);
        expect(relation.amount, relation.id).toBeDefined();
      }
    });

    it("never encodes ownership or identity as a relation", () => {
      for (const relation of record.relations)
        expect(["funded", "sent_to", "withdrew", "bridged"]).toContain(relation.kind);
    });
  },
);

describe("independence is computed from lineage", () => {
  it("does not count two reads of one provider, or unknown lineage", () => {
    const sources = sourcesOf(CASES[0]!);
    const swept = CASES[0]!.relations.find(
      (relation) =>
        relation.sourceIds.includes("block-sweep") && relation.sourceIds.includes("rpc-flow-edges"),
    )!;
    expect(lineageOf(sources, swept.sourceIds).roots).toEqual(new Set(["helius"]));
    expect(isCorroborated(sources, swept.sourceIds)).toBe(false);
    expect(isCorroborated(sources, ["sibling-termini", "rpc-flow-edges"])).toBe(false);
  });

  it("counts different providers: the mixer total rests on Blockscout and Blockaid", () => {
    const record = CASES[1]!;
    const tornado = record.relations.find((relation) => relation.scope === "mixer")!;
    expect(isCorroborated(sourcesOf(record), tornado.sourceIds)).toBe(true);
    // A bridge order read through deBridge inherits the Solana read it was seeded from.
    expect(lineageOf(sourcesOf(record), ["proceeds-bridge"]).roots).toEqual(
      new Set(["debridge", "helius"]),
    );
  });
});

describe("case regressions", () => {
  it("SYN-2026-101 keeps the deployer's six direct funders (C-2)", () => {
    const record = CASES[0]!;
    const deployer = record.entities.find((entity) => entity.kind === "deployer")!;
    const funders = new Set(
      record.relations
        .filter((relation) => relation.to === deployer.id && relation.scope === "internal")
        .map((relation) => relation.from),
    );
    expect(funders.size).toBe(6);
  });

  it("SYN-2026-202 accounts for every unit: three deployments drained, the bridge covers the mixer", () => {
    const record = CASES[1]!;
    const total = (scope: string, kind?: string) =>
      record.relations
        .filter((relation) => relation.scope === scope && (!kind || relation.kind === kind))
        .reduce((sum, relation) => sum + BigInt(relation.amount!.raw), BigInt(0));
    const drains = record.relations.filter((relation) => relation.scope === "drain");
    expect(new Set(drains.map((relation) => relation.from)).size).toBe(3);
    expect(drains.reduce((sum, relation) => sum + relation.count!, 0)).toBe(1021);
    expect((Number(total("drain")) / 1e6).toFixed(2)).toBe("324850.64");
    expect(total("bridge", "bridged")).toBeGreaterThanOrEqual(total("mixer"));
    expect(record.entities.some((entity) => entity.kind === "victim")).toBe(false); // victims stay in the vault
  });
});
