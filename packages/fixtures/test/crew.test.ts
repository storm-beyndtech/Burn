import { buildIndex, type CaseIndex, type GraphEdgeOf, nodeId } from "@burn/case-model";
import { beforeAll, describe, expect, it } from "vitest";
import { CREW, type GeneratedCrew, generateCrew } from "../scripts/crew";

let crew: GeneratedCrew;
let index: CaseIndex;
beforeAll(async () => {
  crew = await generateCrew(1);
  index = buildIndex(crew.files);
});

const wallet = (address: string) => nodeId.wallet("solana", address);
/** Transfers from `from` down to `to`, each no earlier than the one before and none after `by`. */
function stepsBefore(from: string, to: string, by: number): number {
  let reached = new Map([[from, 0]]);
  for (let steps = 1; steps <= 3; steps++) {
    const next = new Map<string, number>();
    for (const [node, since] of reached)
      index.graph.forEachOutEdge(node, (_edge, edge, _source, target) => {
        const time = edge.kind === "funds" && edge.firstSeen ? Date.parse(edge.firstSeen) : null;
        if (time === null || time < since || time > by) return;
        next.set(target, Math.min(time, next.get(target) ?? Number.POSITIVE_INFINITY));
      });
    if (next.has(to)) return steps;
    reached = next;
  }
  return 0;
}

describe("the crew fixture (ADR-045)", () => {
  it("is the same for the same seed", async () => {
    expect(await generateCrew(1)).toEqual(crew);
    expect(await generateCrew(2)).not.toEqual(crew);
  });

  it("reads as twelve dated launches, each by a wallet that launches once", () => {
    expect(index.problems).toEqual([]);
    const edges = [...(index.edgesByKind.get("launches") ?? [])].map(
      (id) => index.graph.getEdgeAttributes(id) as GraphEdgeOf<"launches">,
    );
    expect(edges).toHaveLength(CREW.launches.length);
    expect(new Set(edges.map((edge) => edge.from)).size).toBe(edges.length);
    expect(edges.every((edge) => edge.firstSeen !== null && edge.tx !== null)).toBe(true);
    expect(edges.filter((edge) => edge.role === "creator-or-fee-payer")).toHaveLength(6);
    for (const { mint, creator } of crew.launches)
      expect(index.graph.inNeighbors(nodeId.token("solana", mint))).toEqual([wallet(creator)]);
  });

  it("puts the backer behind the crew's launches only, two or three steps up, before each one", () => {
    for (const { creator, backing, steps, time } of crew.launches) {
      const found = (from: string) => stepsBefore(wallet(from), wallet(creator), time * 1000);
      expect(found(crew.backer), backing).toBe(backing === "crew" ? steps : 0);
      expect(found(crew.service), backing).toBe(backing === "service" ? steps : 0);
      expect(index.graph.inNeighbors(wallet(creator)).length === 0).toBe(backing === "none");
    }
    expect(crew.launches.filter((launch) => launch.backing === "crew")).toHaveLength(8);
  });

  it("has a service that pays far more wallets than the backer", () => {
    const pays = (address: string) =>
      new Set(
        index.graph
          .outEdges(wallet(address))
          .filter((edge) => index.graph.getEdgeAttribute(edge, "kind") === "funds")
          .map((edge) => index.graph.target(edge)),
      ).size;
    expect(pays(crew.service)).toBe(CREW.serviceCustomers + 2);
    expect(pays(crew.backer)).toBe(9);
  });
});
