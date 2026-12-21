import { buildIndex, type CaseIndex, type EdgeKind, type NodeKind } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { beforeAll, describe, expect, it } from "vitest";
import { projectGlobal } from "../../projections/graph";
import {
  activeFilterCount,
  defaultGraphFilters,
  type GraphFilters,
  setMinConfidence,
  setTimeWindow,
  toGraphFilter,
  toggleFilterValue,
} from "./filters";

const NODE_KINDS: NodeKind[] = [
  "note",
  "wallet",
  "token",
  "tx",
  "program",
  "observation",
  "hypothesis",
  "receipt",
  "claim",
  "unresolved",
];
const EDGE_KINDS: EdgeKind[] = [
  "wikilink",
  "funds",
  "pays-fee-for",
  "signs",
  "cosigns",
  "cites",
  "supports",
  "contradicts",
  "derived-from",
  "mentions",
];

let index: CaseIndex;
beforeAll(async () => {
  index = buildIndex(await generateLaunchDesk(1));
});

const project = (filters: GraphFilters, shared: [number, number] | null = null) =>
  projectGlobal(index, toGraphFilter(filters, shared));

describe("graph filters", () => {
  it("filter nothing by default", () => {
    expect(toGraphFilter(defaultGraphFilters)).toEqual({});
    expect(activeFilterCount(defaultGraphFilters)).toBe(0);
    expect(project(defaultGraphFilters).nodes).toHaveLength(index.graph.order);
  });

  it("narrow by node kind: switching one kind off keeps the rest, and all on clears the filter", () => {
    const noNotes = toggleFilterValue(defaultGraphFilters, "nodeKinds", "note", NODE_KINDS);
    expect(noNotes.nodeKinds).not.toContain("note");
    const nodes = project(noNotes).nodes;
    expect(nodes).toHaveLength(index.graph.order - (index.nodesByKind.get("note")?.size ?? 0));
    expect(nodes.some((node) => node.kind === "note")).toBe(false);
    expect(toggleFilterValue(noNotes, "nodeKinds", "note", NODE_KINDS).nodeKinds).toBeNull();
  });

  it("narrow by edge kind and tier", () => {
    let filters = defaultGraphFilters;
    for (const kind of EDGE_KINDS)
      if (kind !== "funds") filters = toggleFilterValue(filters, "edgeKinds", kind, EDGE_KINDS);
    expect(filters.edgeKinds).toEqual(["funds"]);
    const funds = project(filters);
    expect(funds.edges.every((edge) => edge.kind === "funds")).toBe(true);
    expect(funds.edges).toHaveLength(index.edgesByKind.get("funds")?.size ?? 0);

    const noObserved = toggleFilterValue(defaultGraphFilters, "tiers", "observed", [
      "observed",
      "derived",
      "hypothesis",
    ]);
    expect(project(noObserved).edges.every((edge) => edge.tier !== "observed")).toBe(true);
  });

  it("narrow by minimum confidence, and refuse a number outside 0 to 1", () => {
    const all = project(defaultGraphFilters).edges.length;
    const strict = project(setMinConfidence(defaultGraphFilters, 1));
    expect(strict.edges.length).toBeLessThanOrEqual(all);
    expect(strict.edges.length + strict.hidden.confidence).toBeLessThan(all);
    expect(() => setMinConfidence(defaultGraphFilters, 1.5)).toThrow(RangeError);
  });

  it("narrow transfers to the view's window, or the shared one when the view has none", () => {
    const funds = toggleFilterValue(defaultGraphFilters, "edgeKinds", "funds", EDGE_KINDS);
    const onlyFunds: GraphFilters = { ...funds, edgeKinds: ["funds"] };
    const all = project(onlyFunds).edges.length;
    const june: [number, number] = [
      Date.parse("2026-06-01T00:00:00Z"),
      Date.parse("2026-06-30T23:59:59Z"),
    ];
    const inJune = project(setTimeWindow(onlyFunds, [june[1], june[0]])).edges.length;
    expect(inJune).toBeGreaterThan(0);
    expect(inJune).toBeLessThan(all);
    expect(project(onlyFunds, june).edges.length).toBe(inJune);
    // The view's own window wins over the shared one.
    const july: [number, number] = [
      Date.parse("2026-07-01T00:00:00Z"),
      Date.parse("2026-07-31T23:59:59Z"),
    ];
    expect(project(setTimeWindow(onlyFunds, july), june).edges.length).not.toBe(inJune);
    expect(() => setTimeWindow(onlyFunds, [0, Number.POSITIVE_INFINITY])).toThrow(RangeError);
  });

  it("count the filters that are on", () => {
    const filters = setMinConfidence(
      toggleFilterValue(defaultGraphFilters, "tiers", "derived", [
        "observed",
        "derived",
        "hypothesis",
      ]),
      "high",
    );
    expect(activeFilterCount(filters)).toBe(2);
  });
});
