import { describe, expect, it } from "vitest";
import { createPull, HEAVY, type Place, PULL_MOST } from "./pull";

// hub - a - b - c in a row, a leaf off the hub, and one that nothing links to.
const start: Record<string, Place> = {
  hub: { x: 0, y: 0 },
  a: { x: 10, y: 0 },
  b: { x: 20, y: 0 },
  c: { x: 30, y: 0 },
  leaf: { x: 0, y: 10 },
  alone: { x: 500, y: 500 },
};
const links = [
  { from: "hub", to: "a" },
  { from: "a", to: "b" },
  { from: "b", to: "c" },
  { from: "leaf", to: "hub" },
];
const pulled = (to: Place, held = ["hub"]) => {
  const pull = createPull(held, (id) => start[id], links);
  pull.settle(() => to);
  return pull;
};
const moved = (id: string, at: Place | undefined) =>
  Math.hypot((at?.x ?? 0) - (start[id]?.x ?? 0), (at?.y ?? 0) - (start[id]?.y ?? 0));

describe("createPull", () => {
  it("moves nothing until something is dragged", () => {
    const pull = createPull(["hub"], (id) => start[id], links);
    expect(pull.step(() => start.hub)).toBe(false);
    for (const [id, at] of pull.places) expect(moved(id, at)).toBeCloseTo(0);
  });

  it("brings the linked along, the nearer the more, and leaves the unlinked", () => {
    const { places } = pulled({ x: 0, y: -60 });
    expect(places.get("hub")).toEqual({ x: 0, y: -60 });
    const far = ["leaf", "a", "b", "c"].map((id) => moved(id, places.get(id)));
    expect(far[1]).toBeGreaterThan(20);
    expect(far[1]).toBeGreaterThan(far[2] as number);
    expect(far[2]).toBeGreaterThan(far[3] as number);
    expect(far[3]).toBeGreaterThan(1);
    expect(places.has("alone")).toBe(false);
  });

  it("comes to rest, the same way every time, and back when the node goes back", () => {
    expect([...pulled({ x: 40, y: 40 }).places]).toEqual([...pulled({ x: 40, y: 40 }).places]);
    const pull = pulled({ x: 40, y: 40 });
    expect(pull.step(() => ({ x: 40, y: 40 }))).toBe(false);
    pull.settle(() => start.hub);
    for (const [id, at] of pull.places) expect(moved(id, at)).toBeLessThan(1);
  });

  it("pushes aside what stands in the way", () => {
    // `c` dragged almost onto `leaf`, which has no link to it.
    const { places } = pulled({ x: 1, y: 10 }, ["c"]);
    const leaf = places.get("leaf") as Place;
    expect(Math.hypot(leaf.x - 1, leaf.y - 10)).toBeGreaterThan(3);
  });

  /** A hub of `size` leaves at `x`, and its links. */
  const burst = (name: string, size: number, x: number) => ({
    places: Object.fromEntries([
      [name, { x, y: 0 }],
      ...Array.from({ length: size }, (_, i) => [
        `${name}${i}`,
        { x: x + Math.cos(i) * 10, y: Math.sin(i) * 10 },
      ]),
    ]) as Record<string, Place>,
    links: Array.from({ length: size }, (_, i) => ({ from: name, to: `${name}${i}` })),
  });

  it("carries a hub's burst with it, in the shape it had", () => {
    const { places, links: own } = burst("h", 60, 0);
    const pull = createPull(["h"], (id) => places[id], own);
    pull.settle(() => ({ x: 300, y: 100 }));
    for (const [id, at] of pull.places) {
      const stood = places[id] as Place;
      expect(Math.hypot(at.x - stood.x - 300, at.y - stood.y - 100)).toBeLessThan(5);
    }
  });

  it("leaves a heavy hub where it stands, and what is beyond it", () => {
    const [small, big] = [burst("s", 20, 0), burst("b", HEAVY + 1, 200)];
    const places = { ...small.places, ...big.places };
    const all = [...small.links, ...big.links, { from: "s", to: "b" }];
    const pull = createPull(["s"], (id) => places[id], all);
    pull.settle(() => ({ x: -300, y: 0 }));
    expect(pull.places.get("b")).toEqual({ x: 200, y: 0 });
    expect(pull.places.has("b0")).toBe(false);
  });

  it("takes at most PULL_MOST along", () => {
    const { places, links: own } = burst("h", PULL_MOST + 500, 0);
    expect(createPull(["h"], (id) => places[id], own).places.size).toBe(PULL_MOST + 1);
  });
});
