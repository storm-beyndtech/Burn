import {
  buildIndex,
  type CaseIndex,
  createQueryApi,
  type NodeKind,
  type QueryApi,
} from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { beforeAll, describe, expect, it } from "vitest";
import { projectGlobal, projectLocal } from "../src/projections/graph";

let index: CaseIndex;
let api: QueryApi;
/** The busiest wallet: the desk's hub. */
let hub: string;

beforeAll(async () => {
  index = buildIndex(await generateLaunchDesk(1));
  api = createQueryApi(index);
  let most = -1;
  for (const id of index.nodesByKind.get("wallet") ?? []) {
    const degree = index.graph.degree(id);
    if (degree > most) {
      most = degree;
      hub = id;
    }
  }
}, 60_000);

const count = (kinds: NodeKind[]) =>
  kinds.reduce((sum, kind) => sum + (index.nodesByKind.get(kind)?.size ?? 0), 0);

describe("global graph", () => {
  it("holds every node of the index, less the node kinds filtered out", () => {
    expect(projectGlobal(index).nodes).toHaveLength(index.graph.order);
    const kept: NodeKind[] = ["wallet", "tx", "observation"];
    const filtered = projectGlobal(index, { nodeKinds: kept });
    expect(filtered.nodes).toHaveLength(count(kept));
    const ids = new Set(filtered.nodes.map((node) => node.id));
    for (const edge of filtered.edges) {
      expect(ids.has(edge.from) && ids.has(edge.to)).toBe(true);
    }
  });

  it("filters edges as the query API does, counting the ones it couldn't judge", () => {
    const all = projectGlobal(index);
    expect(all.edges).toHaveLength(index.graph.size);
    const funds = projectGlobal(index, { kinds: ["funds"] });
    expect(funds.edges).toHaveLength(index.edgesByKind.get("funds")?.size ?? 0);
    expect(funds.edges.every((edge) => edge.kind === "funds")).toBe(true);
    const words = projectGlobal(index, { minConfidence: "high" });
    // Edges whose confidence is a number can't be judged against a word: hidden, not dropped silently.
    expect(words.hidden.confidence).toBeGreaterThan(0);
    const derived = projectGlobal(index, { tiers: ["derived", "hypothesis"] });
    expect(derived.edges.every((edge) => edge.tier !== "observed")).toBe(true);
  });
});

describe("local graph", () => {
  it("opens depth 2 around the hub, centre first, each node at its depth, capped", () => {
    const local = projectLocal(api, index, [hub], 2);
    expect(local.nodes[0]).toMatchObject({ id: hub, depth: 0 });
    expect(local.nodes.every((node) => node.depth !== null && node.depth <= 2)).toBe(true);
    expect(local.edges.length).toBeLessThanOrEqual(2000);
    expect(local.truncated).toBe(true);
  });

  it("reaches as deep as asked and merges several centres at their nearest depth", () => {
    const one = projectLocal(api, index, [hub], 1);
    expect(one.nodes.every((node) => (node.depth ?? 9) <= 1)).toBe(true);
    const neighbour = one.nodes.find((node) => node.depth === 1);
    if (!neighbour) throw new Error("the hub has no neighbour");
    const both = projectLocal(api, index, [hub, neighbour.id], 1, {}, 100_000);
    expect(both.nodes.find((node) => node.id === neighbour.id)?.depth).toBe(0);
    expect(new Set(both.nodes.map((node) => node.id)).size).toBe(both.nodes.length);
  });

  it("filters node kinds after the walk, keeping the centre", () => {
    const local = projectLocal(api, index, [hub], 2, { nodeKinds: ["observation"] });
    expect(local.nodes[0]?.id).toBe(hub);
    expect(local.nodes.slice(1).every((node) => node.kind === "observation")).toBe(true);
  });

  it("ignores a centre the index doesn't hold", () => {
    expect(projectLocal(api, index, ["wallet:solana:missing"], 2).nodes).toEqual([]);
  });
});
