import Graph from "graphology";
import { bodiesOf, createForces } from "./forces";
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
  /** The links that hold the picture together. */
  edges: readonly (readonly [string, string])[];
  /** Links that only lean: they bring related parts near each other. */
  weak?: readonly (readonly [string, string])[];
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

/** How strongly everything is drawn to the middle, so parts don't drift off. */
const GRAVITY = 0.0025;
const GLIDE = 0.6;

/** Runs the forces on `positions` from hot to cold; only the nodes of `moving` move. */
function settle(
  request: LayoutRequest,
  positions: Record<string, Point>,
  moving: readonly string[],
  steps: number,
) {
  const ids = Object.keys(positions);
  const at = new Map(ids.map((id, index) => [id, index]));
  const pairs = (links: readonly (readonly [string, string])[]) => {
    const seen = new Set<number>();
    return links.flatMap(([from, to]) => {
      const [a, b] = [at.get(from), at.get(to)];
      if (a === undefined || b === undefined || a === b) return [];
      const pair = Math.min(a, b) * ids.length + Math.max(a, b);
      if (seen.has(pair)) return [];
      seen.add(pair);
      return [[a, b] as const];
    });
  };
  const x = Float64Array.from(ids, (id) => (positions[id] as Point).x);
  const y = Float64Array.from(ids, (id) => (positions[id] as Point).y);
  const { links, ...bodies } = bodiesOf(
    ids.length,
    pairs(request.edges),
    pairs(request.weak ?? []),
  );
  const forces = createForces({ x, y, ...bodies }, links, GRAVITY);
  const free = Int32Array.from(moving, (id) => at.get(id) as number);
  for (let step = 0; step < steps; step++) {
    forces.step(Math.max(0.03, (1 - step / steps) ** 1.5), GLIDE, free, free.length);
  }
  ids.forEach((id, index) => {
    positions[id] = { x: x[index] as number, y: y[index] as number };
  });
}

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

  // Settle only the new nodes that have links, with everything already placed standing. One without
  // has nothing to settle against; the pull to the middle would only move it in.
  const linked = fresh.filter((node) => graph.degree(node) > 0);
  if (linked.length > 0) settle(request, positions, linked, 60);
  return { positions, placed: fresh };
}

/** Room for a small case to open out from its trees; a large one starts closer to its shape. */
const OPEN = 1.6;
/** How much wider than tall the block of small parts is, as a panel is. */
const WIDE = 1.45;
/** Room left between two parts that nothing links. */
const BETWEEN = 6;

/**
 * A full layout, what a first open and the re-layout command run: the same for every size of case.
 * Trees put each node beside its hub at once, then the forces open them out. The start has no
 * chance in it, so the same request gives the same picture.
 */
function relayout(request: LayoutRequest) {
  const graph = graphOf(request);
  const positions = rosettes(graph);
  for (const point of Object.values(positions)) {
    point.x *= OPEN;
    point.y *= OPEN;
  }
  // A small case settles fully; a large one gets the passes that keep it to about a second.
  const steps = Math.round(Math.min(200, Math.max(40, 300_000 / (graph.order || 1))));
  settle(request, positions, graph.nodes(), steps);
  for (const [from, to] of request.weak ?? []) {
    if (from !== to && graph.hasNode(from) && graph.hasNode(to)) graph.mergeEdge(from, to);
  }
  shelve(partsOf(graph), positions);
  return { positions, placed: graph.nodes() };
}

/** The nodes of each part of the graph that no link joins to another, in the graph's order. */
function partsOf(graph: Graph): string[][] {
  const seen = new Set<string>();
  const parts: string[][] = [];
  for (const start of graph.nodes()) {
    if (seen.has(start)) continue;
    seen.add(start);
    const part = [start];
    for (const node of part) {
      for (const next of graph.neighbors(node)) {
        if (seen.has(next)) continue;
        seen.add(next);
        part.push(next);
      }
    }
    parts.push(part);
  }
  return parts;
}

interface Box {
  points: Point[];
  left: number;
  top: number;
  wide: number;
  tall: number;
}

function boxOf(points: Point[]): Box {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return { points, left, top, wide: right - left, tall: bottom - top };
}

const moveTo = ({ points, left, top }: Box, x: number, y: number) => {
  for (const point of points) {
    point.x += x - left;
    point.y += y - top;
  }
};

/**
 * Parts that nothing links have no distance to each other, so none is made up: the largest stands
 * by itself, its long side across, and the others in a block under it, in rows, by size.
 */
function shelve(parts: readonly string[][], positions: Record<string, Point>) {
  const boxes = parts.map((part) => {
    const points = part.map((node) => positions[node] as Point);
    layDown(points);
    return boxOf(points);
  });
  boxes.sort((a, b) => b.points.length - a.points.length || b.wide - a.wide);
  const [first, ...rest] = boxes;
  if (!first) return;
  moveTo(first, -first.wide / 2, 0);
  rest.sort((a, b) => b.tall - a.tall || b.wide - a.wide);
  const area = rest.reduce((sum, { wide, tall }) => sum + (wide + BETWEEN) * (tall + BETWEEN), 0);
  const across = rest.reduce((most, { wide }) => Math.max(most, wide), Math.sqrt(area * WIDE));
  let [x, y, tall] = [0, 0, 0];
  for (const box of rest) {
    if (x > 0 && x + box.wide > across) {
      y -= tall + BETWEEN;
      x = 0;
    }
    // The first of a row is its tallest.
    if (x === 0) tall = box.tall;
    // The graph's y runs up, so a row hangs from its top.
    moveTo(box, x - across / 2, y - BETWEEN * 2 - (tall + box.tall) / 2);
    x += box.wide + BETWEEN;
  }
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
          relayout(request);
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
