import { describe, expect, it } from "vitest";
import type { GraphViewNode } from "../../projections/graph";
import {
  addGroup,
  type ColourGroup,
  colourNodes,
  groupLegend,
  moveGroup,
  parseGroupQuery,
  removeGroup,
  updateGroup,
} from "./groups";

const node = (id: string, kind: GraphViewNode["kind"], label: string): GraphViewNode => ({
  id,
  kind,
  label,
  depth: null,
});
const HUB = node(
  "wallet:solana:7EcDhSYGxXyscszYEp35KHN8vvw3svAuLKTzXwCFLtV",
  "wallet",
  "WAL-001 hub",
);
const LOADER = node(
  "wallet:solana:9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM",
  "wallet",
  "INT-017",
);
const OBS = node("observation:OBS-001", "observation", "OBS-001");
const nodes = [HUB, LOADER, OBS];

describe("colour groups", () => {
  it("parse kind:, id:, label: and bare words, all of which must match", () => {
    const match = (query: string) => {
      const parsed = parseGroupQuery(query);
      if (!parsed.ok) throw new Error(parsed.error);
      return nodes.filter(parsed.match).map((each) => each.label);
    };
    expect(match("kind:wallet")).toEqual(["WAL-001 hub", "INT-017"]);
    expect(match("kind:wallet hub")).toEqual(["WAL-001 hub"]);
    expect(match("label:int-")).toEqual(["INT-017"]);
    expect(match("id:observation:")).toEqual(["OBS-001"]);
    expect(match("7ecdh")).toEqual(["WAL-001 hub"]);
    expect(match("   ")).toEqual([]);
  });

  it("parse part:, the part a case says a wallet plays (ADR-046)", () => {
    const parsed = parseGroupQuery("part:cluster");
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.match({ ...HUB, part: "Cluster wallet" })).toBe(true);
    expect(parsed.match({ ...HUB, part: "CoW Protocol" })).toBe(false);
    expect(parsed.match(HUB)).toBe(false);
  });

  it("explain a query that doesn't parse", () => {
    expect(parseGroupQuery("tag:desk")).toEqual({
      ok: false,
      error: expect.stringContaining("tag:"),
    });
    expect(parseGroupQuery("kind:")).toEqual({
      ok: false,
      error: expect.stringContaining("needs"),
    });
  });

  it("colour each node by the first rule it matches, in rule order", () => {
    const groups: ColourGroup[] = [
      { query: "hub", colour: 3 },
      { query: "kind:wallet", colour: 1 },
      { query: "tag:broken", colour: 2 },
    ];
    expect(colourNodes(groups, nodes)).toEqual(
      new Map([
        [HUB.id, 3],
        [LOADER.id, 1],
      ]),
    );
    const reordered = moveGroup(groups, 1, -1);
    expect(colourNodes(reordered, nodes).get(HUB.id)).toBe(1);
  });

  it("list the rules for the legend, with --viz-group-* tokens only", () => {
    const legend = groupLegend([{ query: "kind:wallet", colour: 12 }]);
    expect(legend).toEqual([{ label: "kind:wallet", token: "--viz-group-12" }]);
  });

  it("add a rule with an unused colour, move, update and remove rules as plain data", () => {
    let groups = addGroup([], "kind:wallet");
    groups = addGroup(groups, "kind:tx");
    expect(groups.map((group) => group.colour)).toEqual([1, 2]);
    expect(moveGroup(groups, 0, -1)).toEqual(groups);
    expect(moveGroup(groups, 1, 1)).toEqual(groups);
    groups = updateGroup(groups, 1, { colour: 7 });
    expect(groups[1]).toEqual({ query: "kind:tx", colour: 7 });
    expect(removeGroup(groups, 0)).toEqual([{ query: "kind:tx", colour: 7 }]);
    // Plain data survives the view state's round trip unchanged.
    expect(JSON.parse(JSON.stringify(groups))).toEqual(groups);
    const full = Array.from({ length: 12 }).reduce<ColourGroup[]>((list) => addGroup(list), []);
    expect(addGroup(full).at(-1)?.colour).toBe(1);
  });
});
