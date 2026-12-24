import { describe, expect, it } from "vitest";
import { jobsOf } from "../../projections/jobs";
import { layoutCase } from "./columns";
import { buildScene, type MapEdge } from "./scene";
import { nearby, TRAIL_LINKS, trailOf } from "./trace";

const pay = (from: string, to: string, ...times: number[]): MapEdge => ({
  id: `${from}>${to}`,
  layer: "funds",
  from,
  to,
  tier: "observed",
  first: times[0] ?? null,
  times,
});
function sceneOf(edges: MapEdge[]) {
  const ids = [...new Set(edges.flatMap(({ from, to }) => [from, to]))];
  const funds = edges.filter(({ layer }) => layer === "funds");
  const jobs = jobsOf(ids, funds);
  const { blocks, places } = layoutCase(ids, funds, jobs);
  const wallets = ids.map((id) => ({ id, label: id, first: null }));
  return buildScene(wallets, edges, blocks, places, jobs);
}
const funds = (edge: MapEdge) => edge.layer === "funds";

describe("trailOf", () => {
  it("follows money back to where it came from and on to where it went", () => {
    const scene = sceneOf([pay("a", "b", 1), pay("b", "c", 2), pay("c", "d", 3), pay("x", "y", 1)]);
    const trail = trailOf(scene, "b", funds);
    expect([...trail.nodes].sort()).toEqual(["a", "b", "c", "d"]);
    expect(trail).toMatchObject({ back: 1, on: 2, tooMany: false });
    expect(trail.edges.has("x>y")).toBe(false);
  });

  it("never takes a payment made before the money arrived", () => {
    // b paid c on day 2, and only got a's money on day 5; it paid d on day 6.
    const scene = sceneOf([pay("a", "b", 5), pay("b", "c", 2), pay("b", "d", 6)]);
    const trail = trailOf(scene, "a", funds);
    expect([...trail.nodes].sort()).toEqual(["a", "b", "d"]);
    expect(trailOf(scene, "c", funds).nodes.has("a")).toBe(false);
  });

  it("uses a later payment on the same link when an earlier one came too soon", () => {
    const scene = sceneOf([
      pay("a", "b", 5),
      pay("b", "c", 2, 7),
      pay("c", "d", 6),
      pay("c", "e", 8),
    ]);
    expect([...trailOf(scene, "a", funds).nodes].sort()).toEqual(["a", "b", "c", "e"]);
  });

  it("takes a payment known only by its day as made at any moment of it", () => {
    const day = (from: string, to: string, first: number, last: number): MapEdge => ({
      ...pay(from, to),
      first,
      days: [[first, last]],
    });
    // b was paid at 5; c some time from 2 to 8, and d from 1 to 4, before the money came.
    const scene = sceneOf([
      pay("a", "b", 5),
      day("b", "c", 2, 8),
      day("b", "d", 1, 4),
      pay("c", "e", 6),
      pay("c", "f", 4),
    ]);
    expect([...trailOf(scene, "a", funds).nodes].sort()).toEqual(["a", "b", "c", "e"]);
    expect(trailOf(scene, "e", funds).nodes.has("a")).toBe(true);
    expect(trailOf(scene, "f", funds).nodes.has("a")).toBe(false);
  });

  it("follows a link with no date, and ends in a ring", () => {
    const scene = sceneOf([pay("a", "b"), pay("b", "c"), pay("c", "a")]);
    expect(trailOf(scene, "a", funds).edges.size).toBe(3);
  });

  it("lights only the wallet's own links when the trail is most of the case", () => {
    const many = Array.from({ length: TRAIL_LINKS + 5 }, (_, at) => pay("hub", `w${at}`, 2));
    const scene = sceneOf([pay("a", "hub", 1), ...many]);
    const trail = trailOf(scene, "a", funds);
    expect(trail.tooMany).toBe(true);
    expect([...trail.edges]).toEqual(["a>hub"]);
  });
});

describe("nearby", () => {
  it("is the wallets' own links, on the layers shown", () => {
    const fee: MapEdge = { ...pay("p", "a", 1), id: "fee", layer: "payer", tier: null };
    const scene = sceneOf([pay("a", "b", 1), pay("b", "c", 2), fee]);
    expect([...nearby(scene, ["a"], funds).edges]).toEqual(["a>b"]);
    expect([...nearby(scene, ["a"], () => true).edges].sort()).toEqual(["a>b", "fee"]);
    expect(nearby(scene, ["gone"], funds).nodes.size).toBe(0);
  });
});
