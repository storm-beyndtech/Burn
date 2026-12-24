import type { ConfidenceWord, EdgeKind, NodeKind, Standing } from "@burn/case-model";
import type { GraphFilter } from "../../projections/graph";

/**
 * BW-06-11: GraphView's filters (09-visualization): node kind, edge kind, tier, minimum
 * confidence and time window. Plain data, so the view keeps them in its view state (BW-06-02) and
 * gets them back after a hide, a move or a popout. `null` means "don't filter on this".
 */
export interface GraphFilters {
  nodeKinds: readonly NodeKind[] | null;
  edgeKinds: readonly EdgeKind[] | null;
  tiers: readonly Standing[] | null;
  /** A number from 0 to 1 or a word; ADR-031 never turns one into the other. */
  minConfidence: number | ConfidenceWord | null;
  /** The view's own window, milliseconds, both ends included. The shared window applies when null. */
  timeWindow: readonly [number, number] | null;
}

export const defaultGraphFilters: GraphFilters = {
  nodeKinds: null,
  edgeKinds: null,
  tiers: null,
  minConfidence: null,
  timeWindow: null,
};

type ListKey = "nodeKinds" | "edgeKinds" | "tiers";
type ListValue<K extends ListKey> = NonNullable<GraphFilters[K]>[number];

/**
 * Turns one value of a list filter on or off. `all` is every value the case holds: switching one
 * off from "no filter" keeps the rest, and switching the last one back on clears the filter.
 */
export function toggleFilterValue<K extends ListKey>(
  filters: GraphFilters,
  key: K,
  value: ListValue<K>,
  all: readonly ListValue<K>[],
): GraphFilters {
  const current = (filters[key] ?? all) as readonly ListValue<K>[];
  const next = current.includes(value)
    ? current.filter((each) => each !== value)
    : all.filter((each) => each === value || current.includes(each));
  const everything = all.every((each) => next.includes(each));
  return { ...filters, [key]: everything ? null : next };
}

export function setMinConfidence(
  filters: GraphFilters,
  least: GraphFilters["minConfidence"],
): GraphFilters {
  if (typeof least === "number" && !(least >= 0 && least <= 1)) {
    throw new RangeError("a minimum confidence is a number from 0 to 1");
  }
  return { ...filters, minConfidence: least };
}

export function setTimeWindow(
  filters: GraphFilters,
  window: GraphFilters["timeWindow"],
): GraphFilters {
  if (window && !window.every(Number.isFinite))
    throw new RangeError("a time window needs two finite times");
  return {
    ...filters,
    timeWindow: window ? [Math.min(...window), Math.max(...window)] : null,
  };
}

/** How many filters are on, for the view's filter button. */
export const activeFilterCount = (filters: GraphFilters) =>
  Object.values(filters).filter((value) => value !== null).length;

/**
 * The projection's filter: the view's own time window, or the shared one brushed on the timeline
 * (BW-06-17) when the view has none.
 */
export function toGraphFilter(
  filters: GraphFilters,
  sharedWindow: readonly [number, number] | null = null,
): GraphFilter {
  const window = filters.timeWindow ?? sharedWindow;
  return {
    ...(filters.nodeKinds && { nodeKinds: [...filters.nodeKinds] }),
    ...(filters.edgeKinds && { kinds: [...filters.edgeKinds] }),
    ...(filters.tiers && { tiers: [...filters.tiers] }),
    ...(filters.minConfidence !== null && { minConfidence: filters.minConfidence }),
    ...(window && {
      timeWindow: {
        from: new Date(window[0]).toISOString(),
        to: new Date(window[1]).toISOString(),
      },
    }),
  };
}
