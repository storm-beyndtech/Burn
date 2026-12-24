import { buildIndex } from "@burn/case-model";
import { describe, expect, it } from "vitest";
import { type PromoterName, promoterCase } from "../../../test/promoter-case";
import { jobsOf } from "../../projections/jobs";
import { projectOperation } from "../../projections/operation";
import { type FundsLink, layoutCase, type Point, placeCase } from "./columns";

const link = (from: string, to: string, first: number | null = null): FundsLink => ({
  from,
  to,
  first,
});
const lay = (ids: string[], links: FundsLink[]) => layoutCase(ids, links, jobsOf(ids, links));
const columnsOf = (layout: ReturnType<typeof lay>) =>
  new Map(layout.blocks.flatMap((block) => block.members.map((id) => [id, block.column] as const)));

/** The promoter case (ADR-044's sketches), as the map reads it. */
function promoter() {
  const { files, named, buyers, crowd } = promoterCase();
  const { entities, flows } = projectOperation(buildIndex(files)).current;
  const ids = [...entities.values()].filter(({ kind }) => kind === "wallet").map(({ id }) => id);
  const links = [...flows.values()].map(({ from, to, time }) => link(from, to, time));
  const id = (address: string) => `wallet:solana:${address}`;
  const name = (each: PromoterName) => id(named[each]);
  return { ids, links, name, buyers: buyers.map(id), crowd: crowd.map(id) };
}

describe("layoutCase", () => {
  it("reads the promoter case left to right: funder, stages, buyers, collector, exchange", () => {
    const { ids, links, name, buyers, crowd } = promoter();
    const column = columnsOf(lay(ids, links));
    expect(column.get(name("FUNDER"))).toBe(0);
    for (const stage of ["STAGE-1", "STAGE-2", "STAGE-3", "PROMOTER"] as const) {
      expect(column.get(name(stage))).toBe(1);
    }
    for (const buyer of buyers) expect(column.get(buyer)).toBe(2);
    expect(column.get(name("POOL"))).toBe(3);
    expect(column.get(name("COLLECTOR"))).toBe(3);
    expect(column.get(name("EXCHANGE"))).toBe(4);
    // The public joins late, so it stands beside the pool it paid, not at the start.
    for (const person of crowd) expect(column.get(person)).toBe(2);
  });

  it("groups the public and each stage's buyers, and leaves the named wallets alone", () => {
    const { ids, links, name, crowd } = promoter();
    const crowds = lay(ids, links).blocks.filter((block) => block.crowd);
    expect(crowds.map((block) => block.members.length).sort((a, b) => a - b)).toEqual([
      8, 8, 8, 40,
    ]);
    expect(crowds.find((block) => block.members.length === 40)?.members).toEqual(
      expect.arrayContaining(crowd),
    );
    expect(crowds.flatMap((block) => block.members)).not.toContain(name("COLLECTOR"));
  });

  it("makes one crowd by job when a column of small crowds would stand too tall", () => {
    // 18 collectors, each paid by 15 wallets of its own: 18 crowds in the first column.
    const links = Array.from({ length: 18 }, (_, hub) =>
      Array.from({ length: 15 }, (_, payer) =>
        link(`p${hub}-${payer}`, `hub${hub}`, hub * 100 + payer),
      ),
    ).flat();
    const ids = [...new Set(links.flatMap(({ from, to }) => [from, to]))];
    const layout = lay(ids, links);
    const start = layout.blocks.filter(({ column }) => column === 0);
    expect(start.map(({ members }) => members.length)).toEqual([270]);
    const all = Object.values(layout.places);
    const span = (values: number[]) => Math.max(...values) - Math.min(...values);
    expect(span(all.map(({ y }) => y))).toBeLessThan(1_400);
  });

  describe("links of one moment", () => {
    const DAY = 1_000;
    const steps = (links: FundsLink[]) => {
      const column = columnsOf(lay([...new Set(links.flatMap((l) => [l.from, l.to]))], links));
      return Object.fromEntries(column);
    };

    it("follows the money, not the alphabet", () => {
      expect(steps([link("b", "a", DAY), link("c", "b", DAY), link("d", "c", DAY)])).toEqual({
        d: 0,
        c: 1,
        b: 2,
        a: 3,
      });
    });

    it("breaks a ring at one link, the same whatever order it is given in", () => {
      const ring = [link("a", "b", DAY), link("b", "c", DAY), link("c", "a", DAY)];
      expect(steps(ring)).toEqual({ a: 0, b: 1, c: 2 });
      expect(steps([...ring].reverse())).toEqual({ a: 0, b: 1, c: 2 });
    });

    it("stands a wallet paid at no known time after who paid it, not at the start", () => {
      expect(steps([link("a", "b"), link("b", "c", DAY)])).toEqual({ a: 0, b: 1, c: 2 });
    });
  });

  it("gives the same layout whatever order the case loads in", () => {
    const { ids, links } = promoter();
    const one = lay(ids, links);
    const other = lay([...ids].reverse(), [...links].reverse());
    expect(other.places).toEqual(one.places);
  });

  it("never stands a wallet left of the wallet that first funded it", () => {
    const { ids, links } = promoter();
    // And with money running in rings, by date.
    const ring = ["a", "b", "c", "d"];
    const rings = [link("a", "b", 1), link("b", "c", 2), link("c", "a", 3), link("d", "a", 0)];
    for (const [who, what] of [
      [ids, links],
      [ring, rings],
    ] as const) {
      const { places, funderOf } = lay([...who], [...what]);
      expect(funderOf.size).toBeGreaterThan(0);
      for (const [id, funder] of funderOf) {
        expect(places[id]?.x).toBeGreaterThan(places[funder]?.x as number);
      }
    }
  });

  it("places every wallet: undated funds, a ring, one that paid itself, one with none", () => {
    const ids = ["a", "b", "c", "x", "y", "self", "alone"];
    const layout = lay(ids, [
      link("b", "c"),
      link("a", "b"),
      link("x", "y"),
      link("y", "x"),
      link("self", "self"),
    ]);
    expect(Object.keys(layout.places).sort()).toEqual([...ids].sort());
    for (const { x, y } of Object.values(layout.places)) {
      expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
    }
    const column = columnsOf(layout);
    expect([column.get("a"), column.get("b"), column.get("c")]).toEqual([0, 1, 2]);
    expect(column.get("alone")).toBeNull();
    const lowest = Math.max(...["a", "b", "c", "x", "y"].map((id) => layout.places[id]?.y ?? 0));
    expect(layout.places.alone?.y).toBeGreaterThan(lowest);
  });

  it("is empty for a case with no wallets", () => {
    expect(lay([], [])).toMatchObject({ blocks: [], places: {} });
  });

  it("stands no two wallets on one spot", () => {
    const { ids, links } = promoter();
    const spots = Object.values(lay(ids, links).places).map(({ x, y }) => `${x} ${y}`);
    expect(new Set(spots).size).toBe(ids.length);
  });
});

describe("placeCase", () => {
  const { ids, links, name } = promoter();
  const layout = lay(ids, links);

  it("is the layout when nothing is kept", () => {
    expect(placeCase(layout, {})).toEqual(layout.places);
  });

  it("moves nothing that is kept, and stands a new wallet beside its funder", () => {
    const moved: Record<string, Point> = {};
    for (const id of ids) {
      const at = layout.places[id] as Point;
      if (id !== name("PROMOTER")) moved[id] = { x: at.x + 500, y: at.y - 40 };
    }
    const places = placeCase(layout, moved);
    for (const [id, at] of Object.entries(moved)) expect(places[id]).toEqual(at);
    const [promoterAt, funderAt] = [places[name("PROMOTER")], places[name("FUNDER")]];
    expect(promoterAt?.x).toBeGreaterThan(funderAt?.x as number);
    const spots = Object.values(places).map(({ x, y }) => `${Math.round(x)} ${Math.round(y)}`);
    expect(new Set(spots).size).toBe(ids.length);
  });
});
