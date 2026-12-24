import { describe, expect, it } from "vitest";
import { createPull, HEAVY, type Place, PULL_MOST, type PullLink } from "./pull";

type Places = Record<string, Place>;

/** A hub at `x` with `size` nodes in a ring round it, and its links. */
const burst = (name: string, size: number, x: number, ring = 10) => ({
  places: Object.fromEntries([
    [name, { x, y: 0 }],
    ...Array.from({ length: size }, (_, i) => {
      const angle = (i / size) * Math.PI * 2;
      return [`${name}${i}`, { x: x + Math.cos(angle) * ring, y: Math.sin(angle) * ring }];
    }),
  ]) as Places,
  links: Array.from({ length: size }, (_, i): PullLink => ({ from: name, to: `${name}${i}` })),
});
const pullOf = (places: Places, links: readonly PullLink[], held: string[]) =>
  createPull(held, Object.keys(places), (id) => places[id], links);
const apart = (a: Place | undefined, b: Place | undefined) =>
  Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0));

// Two bursts tied by their hubs, and a node that nothing links to.
const [one, two] = [burst("a", 12, 0), burst("b", 12, 60)];
const start: Places = { ...one.places, ...two.places, alone: { x: 500, y: 500 } };
const links = [...one.links, ...two.links, { from: "a", to: "b" }];

describe("createPull", () => {
  it("moves nothing until something is dragged", () => {
    const pull = pullOf(start, links, ["a"]);
    pull.settle(() => start.a);
    for (const [id, at] of pull.places) expect(apart(at, start[id])).toBeLessThan(0.1);
  });

  it("brings a hub's burst along and opens it round the hub again", () => {
    const to = { x: -200, y: 120 };
    const pull = pullOf(start, links, ["a"]);
    pull.settle(() => to);
    expect(pull.places.get("a")).toEqual(to);
    const own = one.links.map(({ to: id }) => pull.places.get(id) as Place);
    for (const at of own) expect(apart(at, to)).toBeLessThan(25);
    // Round it, not trailing behind: the middle of the burst is near the hub.
    const middle = {
      x: own.reduce((sum, at) => sum + at.x, 0) / own.length,
      y: own.reduce((sum, at) => sum + at.y, 0) / own.length,
    };
    expect(apart(middle, to)).toBeLessThan(6);
  });

  it("moves the next burst less, and what nothing links to not at all", () => {
    const pull = pullOf(start, links, ["a"]);
    pull.settle(() => ({ x: -200, y: 120 }));
    const other = apart(pull.places.get("b"), start.b);
    expect(other).toBeGreaterThan(5);
    expect(other).toBeLessThan(apart({ x: -200, y: 120 }, start.a));
    expect(pull.places.has("alone")).toBe(false);
  });

  it("settles into a new shape and stays there, the same way every time", () => {
    const run = () => {
      const pull = pullOf(start, links, ["a"]);
      pull.settle(() => ({ x: 40, y: 80 }));
      return pull;
    };
    expect([...run().places]).toEqual([...run().places]);
    const pull = run();
    const settled = new Map([...pull.places].map(([id, at]) => [id, { ...at }]));
    for (let step = 0; step < 20; step++) pull.step(() => ({ x: 40, y: 80 }));
    for (const [id, at] of pull.places) expect(apart(at, settled.get(id))).toBeLessThan(0.5);
  });

  it("makes room for a node dropped into a crowd it has no link to", () => {
    const places: Places = { ...one.places, stranger: { x: 300, y: 0 } };
    const at = places.a0 as Place;
    const pull = pullOf(places, one.links, ["stranger"]);
    pull.settle(() => ({ x: at.x + 0.1, y: at.y }));
    expect(apart(pull.places.get("a0"), at)).toBeGreaterThan(1.5);
  });

  it("in a large case leaves a heavy hub, and what the drag doesn't reach, where they stand", () => {
    const [small, big] = [burst("s", 20, 0), burst("h", PULL_MOST + 200, 600, 200)];
    const places = { ...small.places, ...big.places };
    const all = [...small.links, ...big.links, { from: "s", to: "h" }];
    expect(big.links.length).toBeGreaterThan(HEAVY);
    const pull = pullOf(places, all, ["s"]);
    pull.settle(() => ({ x: -300, y: 0 }));
    expect(pull.places.get("h")).toEqual({ x: 600, y: 0 });
    expect(pull.places.has("h0")).toBe(false);
    expect(apart(pull.places.get("s0"), { x: -300, y: 0 })).toBeLessThan(30);
  });

  it("in a large case brings a heavy hub's burst back round it, up to the next one", () => {
    const [big, next] = [burst("h", PULL_MOST + 200, 0, 200), burst("n", HEAVY + 1, 900, 80)];
    const twig = { x: 215, y: 0 };
    const places: Places = { ...big.places, ...next.places, twig };
    const all = [...big.links, ...next.links, { from: "h0", to: "twig" }, { from: "h", to: "n" }];
    const pull = pullOf(places, all, ["h"]);
    const to = { x: 90, y: -400 };
    // It trails at first, and closes round the hub once that rests.
    pull.step(() => to);
    expect(apart(pull.places.get("h9"), places.h9)).toBeLessThan(apart(to, places.h));
    pull.settle(() => to);
    for (const id of ["twig", ...big.links.map((link) => link.to)]) {
      const stood = places[id] as Place;
      expect(apart(pull.places.get(id), { x: stood.x + to.x, y: stood.y + to.y })).toBeLessThan(
        0.001,
      );
    }
    expect(pull.places.get("n")).toEqual(next.places.n);
    expect(pull.places.has("n0")).toBe(false);
  });

  it("lets a burst across a bridge lean, and what is a bridge further stay", () => {
    const [big, next, last] = [
      burst("h", PULL_MOST + 200, 0, 100),
      burst("n", 80, 900, 40),
      burst("l", 80, 1800, 40),
    ];
    // A twig as far out as a bridge is still the hub's own.
    const twig = { x: -700, y: 0 };
    const places: Places = { ...big.places, ...next.places, ...last.places, twig };
    const bridges = [
      { from: "h", to: "n" },
      { from: "n", to: "l" },
      { from: "h", to: "twig" },
    ];
    const all = [...big.links, ...next.links, ...last.links, ...bridges];
    const pull = pullOf(places, all, ["h"]);
    pull.settle(() => ({ x: 0, y: -500 }));
    const gone = (id: string) => apart(pull.places.get(id) ?? places[id], places[id]);
    for (const id of ["h9", "twig"]) expect(gone(id)).toBeCloseTo(500, 2);
    expect(gone("n")).toBeGreaterThan(50);
    expect(gone("n")).toBeLessThan(250);
    expect(gone("n3")).toBeCloseTo(gone("n"), 2);
    expect(gone("l")).toBe(0);
  });

  it("makes room where a carried burst comes down", () => {
    const [big, other] = [burst("h", PULL_MOST + 200, 0, 200), burst("s", 6, 600, 4)];
    const pull = pullOf({ ...big.places, ...other.places }, [...big.links, ...other.links], ["h"]);
    expect(pull.places.has("s")).toBe(false);
    pull.settle(() => ({ x: 400, y: 0 }));
    expect([...pull.places.keys()].some((id) => id.startsWith("s"))).toBe(true);
  });

  it("in a large case wakes what a dragged node runs into, and takes at most PULL_MOST", () => {
    const [small, big] = [burst("s", 3, 0), burst("h", PULL_MOST + 200, 600, 200)];
    const places = { ...small.places, ...big.places };
    const at = places.h7 as Place;
    const pull = pullOf(places, [...small.links, ...big.links], ["s"]);
    expect(pull.places.has("h7")).toBe(false);
    pull.settle(() => ({ x: at.x + 0.2, y: at.y }));
    expect(apart(pull.places.get("h7"), at)).toBeGreaterThan(1);
    // A chain can't bring the whole case along.
    const chain = Array.from({ length: PULL_MOST * 2 }, (_, i) => `c${i}`);
    const line = Object.fromEntries(chain.map((id, i) => [id, { x: i * 5, y: 0 }]));
    const ties = chain.slice(1).map((id, i) => ({ from: `c${i}`, to: id }));
    expect(pullOf(line, ties, ["c0"]).places.size).toBe(PULL_MOST + 1);
  });
});
