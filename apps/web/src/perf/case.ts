import type { IndexSnapshot } from "@burn/case-model";

/** `?case=desk`: the case as the app opens it (case.ts), not the sizes 08-guardrails names. */
export const DESK = "desk";

/** Which view the perf page mounts: `?view=graph` or `?view=map`. */
export type PerfView = "graph" | "map";

/** 08-guardrails: GraphView's global budget is measured at 20,000 nodes and 60,000 edges. */
export const GRAPH_NODES = 20_000;
export const GRAPH_EDGES = 60_000;

/** What the perf worker posts back: the case's index and the node the local view opens on. */
export type PerfMessage =
  | { type: "loaded"; snapshot: IndexSnapshot; hub: string }
  | { type: "failed"; message: string };
