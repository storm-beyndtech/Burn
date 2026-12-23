import { describe, expect, it } from "vitest";
import { jobsOf } from "../../projections/jobs";
import { layoutCase } from "./columns";
import { buildScene, type MapEdge } from "./scene";

const edge = (from: string, to: string, first: number | null, more: Partial<MapEdge> = {}) => ({
  id: `${more.layer ?? "funds"} ${from}>${to}`,
  layer: "funds" as const,
  from,
  to,
  tier: "derived" as const,
  first,
  times: first === null ? [] : [first],
  ...more,
});

/** One funder, eight wallets it paid, and the two of them that paid on. */
const crowd = Array.from({ length: 8 }, (_, at) => `w${at}`);
const ids = ["funder", ...crowd, "end"];
const edges: MapEdge[] = [
  ...crowd.map((id, at) => edge("funder", id, 10 + at, at === 3 ? { tier: "observed" } : {})),
  ...crowd.map((id, at) => edge(id, "end", 100 + at)),
  edge("funder", "w0", 10, { layer: "payer", tier: null }),
];
const funds = edges.filter(({ layer }) => layer === "funds");
const jobs = jobsOf(ids, funds);
const layout = layoutCase(ids, funds, jobs);
const wallets = ids.map((id) => ({ id, label: id, first: id === "funder" ? 10 : 11 }));
const scene = buildScene(wallets, edges, layout.blocks, layout.places, jobs);

describe("buildScene", () => {
  it("draws the crowd as one group with a box round its wallets", () => {
    const group = scene.node.get("w0")?.group;
    expect(group).toMatchObject({ crowd: true, job: "passes-on" });
    expect(group?.nodes).toHaveLength(8);
    for (const { x, y } of group?.nodes ?? []) {
      expect(x).toBeGreaterThanOrEqual(group?.x0 as number);
      expect(y).toBeLessThanOrEqual(group?.y1 as number);
    }
  });

  it("carries the links between two groups on one ribbon per layer", () => {
    const between = scene.ribbons.filter(({ to }) => to.crowd);
    expect(between.map(({ layer, edges }) => [layer, edges.length])).toEqual([
      ["funds", 8],
      ["payer", 1],
    ]);
    expect(scene.ribbonOf.get("funds w5>end")?.to.nodes[0]?.id).toBe("end");
  });

  it("lands ribbons side by side along a crowd, in the order of where they come from", () => {
    const group = scene.node.get("w0")?.group;
    const [into] = scene.ribbons.filter(({ to }) => to === group);
    expect(into?.a).toBe(scene.node.get("funder")?.group);
    // One ribbon has the whole side, so it lands in the middle.
    expect(into?.b).toEqual({ x: group?.x, y: group?.y });
    const two = [...edges, edge("other", "w1", 5)];
    const places = { ...layout.places, other: { x: 0, y: -500 } };
    const blocks = [
      ...layout.blocks,
      { id: "other", column: 0, job: "money-in" as const, members: ["other"], crowd: false },
    ];
    const made = buildScene(
      [...wallets, { id: "other", label: "other", first: 5 }],
      two,
      blocks,
      places,
      jobs,
    );
    const ends = made.ribbonsBy.funds.filter(({ to }) => to.crowd);
    const at = (from: string) => ends.find((each) => each.from.id === from)?.b.y as number;
    expect(at("other")).toBeLessThan(at("funder"));
    const crowded = made.node.get("w0")?.group;
    for (const { b } of ends) {
      expect(b.y).toBeGreaterThanOrEqual(crowded?.y0 as number);
      expect(b.y).toBeLessThanOrEqual(crowded?.y1 as number);
    }
  });

  it("gives a ribbon its first link's time and its surest link's tier", () => {
    const [funds, payer] = scene.ribbons.filter(({ to }) => to.crowd);
    expect(funds).toMatchObject({ first: 10, tier: "observed" });
    expect(payer?.tier).toBeNull();
  });

  it("shows a ribbon and a group throughout when anything in them has no date", () => {
    const undated = edges.map((each) =>
      each.id === "funds funder>w2" ? { ...each, first: null, times: [] } : each,
    );
    const people = wallets.map((each) => (each.id === "w2" ? { ...each, first: null } : each));
    const made = buildScene(people, undated, layout.blocks, layout.places, jobs);
    expect(made.ribbonOf.get("funds funder>w2")?.first).toBeNull();
    expect(made.node.get("w2")?.group.first).toBeNull();
  });

  it("lists each wallet's links and bounds the map", () => {
    expect(scene.edgesOf.get("funder")).toHaveLength(9);
    expect(scene.node.get("funder")?.partners).toBe(8);
    expect(scene.bounds.x1).toBe(scene.node.get("end")?.x);
    expect(buildScene([], [], [], {}, new Map()).bounds).toEqual({ x0: 0, y0: 0, x1: 0, y1: 0 });
  });
});
