import type { Standing } from "@burn/case-model";
import type { Job } from "../../projections/jobs";
import type { Block, Places, Point } from "./columns";

/**
 * BW-06-27: what the case map draws, ported from the replay's `buildScene` (rugburn-client
 * `map-renderer.ts` at `33d4a49`): each wallet, its block, and for each pair of blocks one ribbon
 * per layer carrying the links between them.
 */
export type OperationLayer = "funds" | "payer" | "signer" | "cosigner" | "dust";

/** One link: a summed funds total, a role between two wallets, or dust one sent another. */
export interface MapEdge {
  id: string;
  layer: OperationLayer;
  from: string;
  to: string;
  /** For funds: the surest among its flows. A role has none, or is reported with no transaction. */
  tier: Standing | null;
  /** Its first flow's time; null when none is dated. */
  first: number | null;
  /** The time of every flow that has one, sorted, for the shared time window. */
  times: readonly number[];
  /** The first and last moment of each flow the case gives only the day of. */
  days?: readonly (readonly [number, number])[];
}

export interface SceneNode {
  id: string;
  label: string;
  x: number;
  y: number;
  /** In world units: a lone wallet is larger, and more so with more links. */
  r: number;
  job: Job;
  /** The part the case says it plays (ADR-046). */
  part?: string;
  /** The wallets it shares funds with. */
  partners: number;
  first: number | null;
  group: SceneGroup;
}

export interface SceneGroup {
  id: string;
  crowd: boolean;
  job: Job["kind"];
  /** Steps from money already in the case; null for wallets with no funds on record. */
  column: number | null;
  nodes: SceneNode[];
  /** The box round its wallets, and its middle. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  x: number;
  y: number;
  /** When its first wallet appears; null when one has no date, so it always shows. */
  first: number | null;
}

export interface Ribbon {
  id: string;
  layer: OperationLayer;
  from: SceneGroup;
  to: SceneGroup;
  /** Where it leaves and lands: a crowd's ribbons share its height, in the order they arrive. */
  a: Point;
  b: Point;
  edges: MapEdge[];
  ids: ReadonlySet<string>;
  first: number | null;
  /** Its links' first moments, sorted, so the clock's share of them is one search; undated first. */
  firsts: Float64Array;
  /** The surest tier it carries. */
  tier: Standing | null;
  /** The money's main way into or out of one of its blocks: no ribbon there carries more links. */
  main: boolean;
}

export interface Scene {
  nodes: SceneNode[];
  node: ReadonlyMap<string, SceneNode>;
  groups: SceneGroup[];
  edges: readonly MapEdge[];
  edge: ReadonlyMap<string, MapEdge>;
  /** How many of the links are funds. */
  funds: number;
  /** Where each column stands: its middle block, so one dragged away doesn't take the name along. */
  columns: readonly { step: number; x: number; name?: string }[];
  ribbons: Ribbon[];
  ribbonsBy: Readonly<Record<OperationLayer, readonly Ribbon[]>>;
  ribbonOf: ReadonlyMap<string, Ribbon>;
  /** Each wallet's links. */
  edgesOf: ReadonlyMap<string, readonly MapEdge[]>;
  bounds: { x0: number; y0: number; x1: number; y1: number };
}

/** The surest tier first: a link is as sure as the surest flow it carries. */
const TIER_RANK: Record<Standing, number> = {
  observed: 0,
  derived: 1,
  reported: 2,
  hypothesis: 3,
};
/** Whether one is surer than another; a role that names its transactions has no tier, and is sure. */
export const surer = (a: Standing | null, b: Standing | null) =>
  TIER_RANK[a ?? "observed"] < TIER_RANK[b ?? "observed"];

const CROWD_R = 3.4;
const LONE_R = 6;
const LONE_R_MOST = 11;

/** The earlier of two first moments, where null has no date and so is always there. */
const earlier = (a: number | null, b: number | null) =>
  a === null || b === null ? null : Math.min(a, b);

/** The links' first moments, sorted; one with no date counts from the start. */
export const firstsOf = (edges: readonly MapEdge[]) =>
  Float64Array.from(edges, (edge) => edge.first ?? Number.NEGATIVE_INFINITY).sort();

/**
 * Gives each ribbon its own stretch of the crowds it joins, as wide as its share of their links and
 * in the order of what stands across from it, so ribbons fan out side by side instead of piling on
 * one point (BW-06-37).
 */
function spreadPorts(ribbons: readonly Ribbon[]) {
  for (const [end, other] of [
    ["from", "to"],
    ["to", "from"],
  ] as const) {
    const sides = new Map<string, Ribbon[]>();
    for (const ribbon of ribbons) {
      if (!ribbon[end].crowd) continue;
      const key = `${ribbon.layer} ${ribbon[end].id}`;
      const list = sides.get(key);
      if (list) list.push(ribbon);
      else sides.set(key, [ribbon]);
    }
    for (const list of sides.values()) {
      list.sort((p, q) => p[other].y - q[other].y || (p.id < q.id ? -1 : 1));
      const share = (ribbon: Ribbon) => Math.sqrt(ribbon.edges.length);
      const all = list.reduce((sum, ribbon) => sum + share(ribbon), 0);
      const { x, y0, y1 } = (list[0] as Ribbon)[end];
      let before = 0;
      for (const ribbon of list) {
        const y = y0 + ((before + share(ribbon) / 2) / all) * (y1 - y0);
        ribbon[end === "from" ? "a" : "b"] = { x, y };
        before += share(ribbon);
      }
    }
  }
}

/** Marks each block's widest funds ribbon in and its widest out, so a dense case has a shape. */
function markMain(ribbons: readonly Ribbon[]) {
  for (const end of ["from", "to"] as const) {
    const widest = new Map<string, Ribbon>();
    for (const ribbon of ribbons) {
      const best = widest.get(ribbon[end].id);
      const more = ribbon.edges.length - (best?.edges.length ?? 0);
      if (!best || more > 0 || (more === 0 && ribbon.id < best.id)) {
        widest.set(ribbon[end].id, ribbon);
      }
    }
    for (const ribbon of widest.values()) ribbon.main = true;
  }
}

/** The box round a group's wallets, and its middle. */
function boxed(group: SceneGroup) {
  group.x0 = group.y0 = Number.POSITIVE_INFINITY;
  group.x1 = group.y1 = Number.NEGATIVE_INFINITY;
  for (const { x, y } of group.nodes) {
    group.x0 = Math.min(group.x0, x);
    group.y0 = Math.min(group.y0, y);
    group.x1 = Math.max(group.x1, x);
    group.y1 = Math.max(group.y1, y);
  }
  group.x = (group.x0 + group.x1) / 2;
  group.y = (group.y0 + group.y1) / 2;
}

/**
 * Moves wallets of a built scene in place, for the frames of a drag: building the launch desk's
 * again takes too long for one. The next build, from the places the drag ends on, replaces it.
 */
export function shiftScene(scene: Scene, ids: readonly string[], dx: number, dy: number) {
  const groups = new Set<SceneGroup>();
  for (const id of ids) {
    const node = scene.node.get(id);
    if (!node) continue;
    node.x += dx;
    node.y += dy;
    groups.add(node.group);
  }
  for (const group of groups) boxed(group);
  spreadPorts(scene.ribbons);
}

export function buildScene(
  wallets: readonly { id: string; label: string; first: number | null; part?: string }[],
  edges: readonly MapEdge[],
  blocks: readonly Block[],
  places: Places,
  jobs: ReadonlyMap<string, Job>,
  /** What each column is called, where the case says; the rest say how many steps they are. */
  names: ReadonlyMap<number, string> = new Map(),
): Scene {
  const byId = new Map(wallets.map((wallet) => [wallet.id, wallet]));
  const partners = new Map<string, Set<string>>();
  const edgesOf = new Map<string, MapEdge[]>();
  for (const edge of edges) {
    for (const [end, other] of [
      [edge.from, edge.to],
      [edge.to, edge.from],
    ] as const) {
      const list = edgesOf.get(end);
      if (list) list.push(edge);
      else edgesOf.set(end, [edge]);
      if (edge.layer !== "funds" || end === other) continue;
      const set = partners.get(end);
      if (set) set.add(other);
      else partners.set(end, new Set([other]));
    }
  }

  const nodes: SceneNode[] = [];
  const node = new Map<string, SceneNode>();
  const groups: SceneGroup[] = [];
  for (const block of blocks) {
    const group: SceneGroup = {
      id: block.id,
      crowd: block.crowd,
      job: block.job,
      column: block.column,
      nodes: [],
      x0: 0,
      y0: 0,
      x1: 0,
      y1: 0,
      x: 0,
      y: 0,
      first: Number.POSITIVE_INFINITY,
    };
    for (const id of block.members) {
      const place = places[id];
      const wallet = byId.get(id);
      if (!place || !wallet) continue;
      const count = partners.get(id)?.size ?? 0;
      const made: SceneNode = {
        ...wallet,
        x: place.x,
        y: place.y,
        r: block.crowd ? CROWD_R : Math.min(LONE_R_MOST, LONE_R + Math.log2(1 + count)),
        job: jobs.get(id) ?? { kind: "unknown", rule: "No funds on record" },
        partners: count,
        group,
      };
      nodes.push(made);
      node.set(id, made);
      group.nodes.push(made);
      group.first = earlier(group.first, wallet.first);
    }
    if (group.nodes.length === 0) continue;
    boxed(group);
    groups.push(group);
  }

  const ribbons = new Map<string, Ribbon & { ids: Set<string> }>();
  const ribbonOf = new Map<string, Ribbon>();
  for (const edge of edges) {
    const from = node.get(edge.from)?.group;
    const to = node.get(edge.to)?.group;
    if (!from || !to || from === to) continue;
    const key = `${edge.layer} ${from.id}>${to.id}`;
    let ribbon = ribbons.get(key);
    if (!ribbon) {
      const { layer, first, tier } = edge;
      const empty = { edges: [], ids: new Set<string>(), firsts: new Float64Array() };
      ribbon = { id: key, layer, from, to, a: from, b: to, ...empty, first, tier, main: false };
      ribbons.set(key, ribbon);
    }
    ribbon.edges.push(edge);
    ribbon.ids.add(edge.id);
    ribbon.first = earlier(ribbon.first, edge.first);
    if (surer(edge.tier, ribbon.tier)) ribbon.tier = edge.tier;
    ribbonOf.set(edge.id, ribbon);
  }

  for (const ribbon of ribbons.values()) ribbon.firsts = firstsOf(ribbon.edges);
  spreadPorts([...ribbons.values()]);
  const byLayer = (layer: OperationLayer) =>
    [...ribbons.values()].filter((ribbon) => ribbon.layer === layer);

  const funds = byLayer("funds");
  markMain(funds);

  const spread = new Map<number, number[]>();
  for (const { column, x } of groups) {
    if (column === null) continue;
    const seen = spread.get(column);
    if (seen) seen.push(x);
    else spread.set(column, [x]);
  }

  const bounds = { x0: 0, y0: 0, x1: 0, y1: 0 };
  groups.forEach((group, at) => {
    bounds.x0 = at === 0 ? group.x0 : Math.min(bounds.x0, group.x0);
    bounds.y0 = at === 0 ? group.y0 : Math.min(bounds.y0, group.y0);
    bounds.x1 = at === 0 ? group.x1 : Math.max(bounds.x1, group.x1);
    bounds.y1 = at === 0 ? group.y1 : Math.max(bounds.y1, group.y1);
  });
  return {
    nodes,
    node,
    groups,
    edges,
    edge: new Map(edges.map((edge) => [edge.id, edge])),
    funds: edges.filter((edge) => edge.layer === "funds").length,
    columns: [...spread]
      .map(([step, xs]) => {
        xs.sort((a, b) => a - b);
        const name = names.get(step);
        return { step, x: xs[xs.length >> 1] as number, ...(name !== undefined && { name }) };
      })
      .sort((a, b) => a.step - b.step),
    ribbons: [...ribbons.values()],
    ribbonsBy: {
      funds,
      payer: byLayer("payer"),
      signer: byLayer("signer"),
      cosigner: byLayer("cosigner"),
      dust: byLayer("dust"),
    },
    ribbonOf,
    edgesOf,
    bounds,
  };
}
