import Graph from "graphology";
import forceAtlas2 from "graphology-layout-forceatlas2";
import { type Point, rosettes } from "./rosettes";

/**
 * BW-06-08: the layout worker (09-visualization, "Spatial continuity"). Positions are per-view
 * state, seeded from the previous positions. Placing keeps every node that already has a position
 * exactly where it is, puts new nodes beside their placed neighbours and settles only those; a full
 * re-layout runs only when the analyst asks for it. Positions are presentation, never evidence.
 */
export type { Point };

export type LayoutRequest = {
  id: number;
  /** `place` keeps every kept position; `relayout` starts again from nothing. */
  type: "place" | "relayout";
  nodes: readonly string[];
  edges: readonly (readonly [string, string])[];
  kept: Readonly<Record<string, Point>>;
  /** Seeds where new nodes start, so the same request gives the same layout. */
  seed?: number;
};

export type LayoutReply =
  | { id: number; type: "laid-out"; positions: Record<string, Point>; placed: string[]; ms: number }
  | { id: number; type: "failed"; message: string };

/** A small seeded generator (mulberry32): layouts are reproducible, so visual tests are too. */
function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Platform {
  performance: { now(): number };
}
const platform = globalThis as unknown as Platform;

function graphOf(request: LayoutRequest) {
  const graph = new Graph({ type: "undirected", multi: false, allowSelfLoops: false });
  for (const node of request.nodes) graph.mergeNode(node);
  for (const [from, to] of request.edges) {
    if (from !== to && graph.hasNode(from) && graph.hasNode(to)) graph.mergeEdge(from, to);
  }
  return graph;
}

/** How far apart linked kept nodes sit, so new nodes start at a familiar distance. */
function typicalLength(graph: Graph, kept: Readonly<Record<string, Point>>) {
  const lengths: number[] = [];
  graph.forEachEdge((_, __, from, to) => {
    const a = kept[from];
    const b = kept[to];
    if (a && b && lengths.length < 2000) lengths.push(Math.hypot(a.x - b.x, a.y - b.y));
  });
  lengths.sort((a, b) => a - b);
  return lengths[lengths.length >> 1] || 1;
}

/**
 * LinLog pulls a cluster tight and pushes clusters apart, with each hub among its
 * leaves, so the communities in a case stand clear of each other (BW-06-38).
 */
const settings = (graph: Graph) => ({
  ...forceAtlas2.inferSettings(graph),
  linLogMode: true,
  outboundAttractionDistribution: false,
  strongGravityMode: false,
  gravity: 0.6,
  scalingRatio: 4,
  slowDown: 4,
  barnesHutOptimize: graph.order > 400,
  barnesHutTheta: 1.2,
});

/** Places new nodes around kept ones; kept nodes don't move at all. */
function place(request: LayoutRequest, random: () => number) {
  const graph = graphOf(request);
  const positions: Record<string, Point> = {};
  for (const node of graph.nodes()) {
    const at = request.kept[node];
    if (at) positions[node] = { x: at.x, y: at.y };
  }
  const fresh = graph.nodes().filter((node) => !positions[node]);
  if (fresh.length === 0) return { positions, placed: [] };

  const length = typicalLength(graph, request.kept);
  // Breadth first from what is placed, so a chain of new nodes grows outward from its anchor.
  const waiting = new Set(fresh);
  let frontier = fresh.filter((node) => graph.neighbors(node).some((other) => positions[other]));
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const node of frontier) {
      if (!waiting.has(node)) continue;
      const anchors = graph.neighbors(node).flatMap((other) => positions[other] ?? []);
      const x = anchors.reduce((sum, point) => sum + point.x, 0) / anchors.length;
      const y = anchors.reduce((sum, point) => sum + point.y, 0) / anchors.length;
      const angle = random() * Math.PI * 2;
      positions[node] = { x: x + Math.cos(angle) * length, y: y + Math.sin(angle) * length };
      waiting.delete(node);
      for (const other of graph.neighbors(node)) if (waiting.has(other)) next.push(other);
    }
    frontier = next;
  }
  // New parts with no placed neighbour start on a ring outside everything placed.
  const placed = Object.values(positions);
  const cx = placed.reduce((sum, point) => sum + point.x, 0) / (placed.length || 1);
  const cy = placed.reduce((sum, point) => sum + point.y, 0) / (placed.length || 1);
  const radius = placed.reduce(
    (most, point) => Math.max(most, Math.hypot(point.x - cx, point.y - cy)),
    0,
  );
  let index = 0;
  for (const node of waiting) {
    const angle = (index++ / waiting.size) * Math.PI * 2;
    positions[node] = {
      x: cx + Math.cos(angle) * (radius + length * 2),
      y: cy + Math.sin(angle) * (radius + length * 2),
    };
  }

  // Settle only the new nodes, among their neighbours, with everything already placed fixed.
  const local = new Graph({ type: "undirected", multi: false, allowSelfLoops: false });
  const add = (node: string, fixed: boolean) => {
    const at = positions[node] as Point;
    local.mergeNode(node, { x: at.x, y: at.y, fixed });
  };
  // A node with no links has nothing to settle against; gravity would only pull it inward.
  const linked = fresh.filter((node) => graph.degree(node) > 0);
  if (linked.length === 0) return { positions, placed: fresh };
  for (const node of linked) add(node, false);
  for (const node of linked) {
    for (const other of graph.neighbors(node)) {
      if (!local.hasNode(other)) add(other, true);
      local.mergeEdge(node, other);
    }
  }
  forceAtlas2.assign(local, { iterations: 60, settings: settings(local), getEdgeWeight: null });
  for (const node of linked) {
    positions[node] = {
      x: local.getNodeAttribute(node, "x"),
      y: local.getNodeAttribute(node, "y"),
    };
  }
  return { positions, placed: fresh };
}

/** Past this many nodes, trees are placed directly (rosettes.ts): forces take too long to untangle. */
const ROSETTES_ABOVE = 2_000;

/** A full layout from a seeded start: what the explicit re-layout command runs. */
function relayout(request: LayoutRequest, random: () => number) {
  const graph = graphOf(request);
  // More nodes than links is a graph of trees: a dense case's backbone.
  if (graph.order > ROSETTES_ABOVE && graph.size < graph.order) {
    return { positions: rosettes(graph), placed: graph.nodes() };
  }
  const spread = Math.sqrt(graph.order) * 10;
  graph.forEachNode((node) => {
    graph.mergeNodeAttributes(node, { x: (random() - 0.5) * spread, y: (random() - 0.5) * spread });
  });
  // A small case settles fully; a large one gets the passes that keep it to seconds.
  const iterations = Math.round(Math.min(500, Math.max(60, 300_000 / graph.order)));
  forceAtlas2.assign(graph, { iterations, settings: settings(graph), getEdgeWeight: null });
  const positions: Record<string, Point> = {};
  graph.forEachNode((node, attributes) => {
    positions[node] = { x: attributes.x as number, y: attributes.y as number };
  });
  layDown(Object.values(positions));
  return { positions, placed: graph.nodes() };
}

/** Turns a layout so its longest side lies across: panels are wider than they are tall. */
function layDown(points: Point[]) {
  if (points.length < 2) return;
  const mean = (of: (point: Point) => number) =>
    points.reduce((sum, point) => sum + of(point), 0) / points.length;
  const [cx, cy] = [mean(({ x }) => x), mean(({ y }) => y)];
  const xx = mean(({ x }) => (x - cx) ** 2);
  const yy = mean(({ y }) => (y - cy) ** 2);
  const xy = mean(({ x, y }) => (x - cx) * (y - cy));
  const angle = Math.atan2(2 * xy, xx - yy) / 2;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  for (const point of points) {
    const [x, y] = [point.x - cx, point.y - cy];
    point.x = x * cos + y * sin;
    point.y = y * cos - x * sin;
  }
}

/** Runs one request. The worker calls this; tests call it directly. */
export function computeLayout(request: LayoutRequest): LayoutReply {
  const started = platform.performance.now();
  try {
    const random = seeded(request.seed ?? 1);
    const { positions, placed } =
      request.type === "place" && request.nodes.some((node) => request.kept[node])
        ? place(request, random)
        : // Nothing is placed yet, as when a case opens: there is no place to keep, so lay it all out.
          relayout(request, random);
    return {
      id: request.id,
      type: "laid-out",
      positions,
      placed,
      ms: platform.performance.now() - started,
    };
  } catch (error) {
    return {
      id: request.id,
      type: "failed",
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

interface WorkerScope {
  WorkerGlobalScope?: unknown;
  postMessage(reply: LayoutReply): void;
  addEventListener(type: "message", listener: (event: { data: LayoutRequest }) => void): void;
}
const scope = globalThis as unknown as WorkerScope;
if (scope.WorkerGlobalScope !== undefined) {
  scope.addEventListener("message", (event) => scope.postMessage(computeLayout(event.data)));
}
