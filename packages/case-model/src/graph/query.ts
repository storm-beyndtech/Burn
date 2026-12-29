import { patternsOf } from "../patterns/detect";
import type { PatternFinding } from "../patterns/types";
import type { ConfidenceWord, StatedConfidence } from "../schema/primitives";
import type { IndexChange } from "./incremental";
import type { CaseIndex, IndexedNode } from "./index";
import {
  CHAIN_EDGE_KINDS,
  type EdgeKind,
  type GraphEdge,
  type NodeKind,
  nodeId,
  type Standing,
  standingOf,
} from "./types";
import { type UnresolvedLink, unresolvedLinks } from "./unresolved";

/**
 * The query API (BW-04-14, 02-architecture): what views, workflows and the agent harness ask the
 * knowledge graph. Every answer is ids into the index, sorted, so the same graph always gives the
 * same answer however it was built; callers read attributes from `index.graph`. Filters never drop
 * anything quietly: an edge a filter can't judge (a confidence word against a number, an undated
 * transfer against a time window) is left out and counted in `hidden`, so the gap shows.
 */

export interface EdgeFilter {
  /** Only these edge kinds. */
  kinds?: EdgeKind[];
  /** Only these tiers (observed, derived, hypothesis), or transfers only reported, apart from observed. */
  tiers?: Standing[];
  /**
   * At least this confidence. A number compares with numbers, a word with words
   * (low < medium < high); ADR-031 never turns one into the other.
   */
  minConfidence?: StatedConfidence;
  /**
   * Edges read from transactions (funds and the payer, signer and cosigner roles) seen inside this
   * window, ISO times, either end open. Other edges aren't events in time and pass.
   */
  timeWindow?: { from?: string; to?: string };
}

/** Edges a filter left out because it couldn't judge them. */
export interface Hidden {
  /** Confidence stated in the other form (a word against a number, or a number against a word). */
  confidence: number;
  /** Edges read from transactions with no time, against a time window. */
  undated: number;
}

export interface Neighbourhood {
  /** The start node first, then by depth and id. */
  nodes: { id: string; depth: number }[];
  /** The edges between them that pass the filter, by id. */
  edges: string[];
  hidden: Hidden;
  /** The answer stopped at `limit` edges: there is more beyond it. */
  truncated: boolean;
}

/** How far a neighbourhood reaches, and how big it may get. */
export interface Reach {
  /** Rings of neighbours, 1 by default. */
  depth?: number;
  /**
   * The most edges to return: nearer rings first, then where each edge is written (file, line,
   * column, then id), so the same graph always keeps the same ones. A hub can make depth 2 the whole case; a view asks for what it can
   * draw, and `truncated` says the rest exists.
   */
  limit?: number;
}

export interface GraphPath {
  /** From `a` to `b`, in order. */
  nodes: string[];
  edges: string[];
}

export interface PathResult {
  /** The path, or `null` when none passes the filter. */
  path: GraphPath | null;
  /** Edges the search met and couldn't judge: a `null` path may run through them. */
  hidden: Hidden;
}

export interface SearchHit {
  id: string;
  kind: NodeKind;
  label: string;
}

export interface SearchResults {
  hits: SearchHit[];
  /** More nodes match than `limit`: the hits are the best ranked of them. */
  truncated: boolean;
}

export type Query =
  | ({ type: "neighbours"; id: string } & Reach & EdgeFilter)
  | ({ type: "path"; from: string; to: string; directed?: boolean } & EdgeFilter)
  | { type: "byKind"; kind: NodeKind | EdgeKind }
  | { type: "search"; text: string; limit?: number }
  | { type: "backlinks"; id: string }
  | { type: "inTransaction"; signature: string }
  | { type: "unresolved" }
  | { type: "patterns"; id?: string };

export type QueryResult<Q extends Query> = Q extends { type: "neighbours" }
  ? Neighbourhood
  : Q extends { type: "path" }
    ? PathResult
    : Q extends { type: "byKind" }
      ? string[]
      : Q extends { type: "search" }
        ? SearchResults
        : Q extends { type: "unresolved" }
          ? UnresolvedLink[]
          : Q extends { type: "patterns" }
            ? PatternFinding[]
            : string[];

const WORDS: Record<ConfidenceWord, number> = { low: 0, medium: 1, high: 2 };
const TIMED = new Set<EdgeKind>(CHAIN_EDGE_KINDS);
/** An answer as text, to compare two. A finding's totals are bigints, which JSON has no form for. */
const written = (result: unknown) =>
  JSON.stringify(result, (_, value) => (typeof value === "bigint" ? `${value}n` : value));
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

type Verdict = "pass" | "fail" | keyof Hidden;

interface Step {
  edge: string;
  other: string;
  attributes: GraphEdge;
}

/** Where an edge is written: file, line, column, then id. Numbers compare fast on a hub. */
const byPlace = (a: Step, b: Step) => {
  const p = a.attributes.source;
  const q = b.attributes.source;
  return (
    (p.file === q.file ? 0 : byText(p.file, q.file)) ||
    p.line - q.line ||
    p.column - q.column ||
    byText(a.edge, b.edge)
  );
};

/** Compares two ISO times to the nanosecond: `Date.parse` keeps milliseconds only. */
function compareTimes(a: string, b: string): number {
  const ms = Date.parse(a) - Date.parse(b);
  if (ms !== 0) return ms;
  const below = (time: string) => (/\.(\d+)/.exec(time)?.[1] ?? "").slice(3, 12).padEnd(9, "0");
  return byText(below(a), below(b));
}

/** Looked up once: a query judges thousands of edges, and only money and co-signing can be reported. */
const standing = standingOf;
const tierOf = (edge: GraphEdge) =>
  edge.kind === "funds" || edge.kind === "cosigns" ? standing(edge) : edge.tier;

function judge(edge: GraphEdge, filter: EdgeFilter): Verdict {
  if (filter.kinds && !filter.kinds.includes(edge.kind)) return "fail";
  if (filter.tiers && !filter.tiers.includes(tierOf(edge))) return "fail";
  const least = filter.minConfidence;
  if (least !== undefined) {
    const stated = edge.confidence;
    if (typeof least === "number" && typeof stated === "number") {
      if (stated < least) return "fail";
    } else if (typeof least === "string" && typeof stated === "string") {
      if (WORDS[stated] < WORDS[least]) return "fail";
    } else return "confidence";
  }
  const window = filter.timeWindow;
  if (window && TIMED.has(edge.kind)) {
    const first = edge.firstSeen ?? edge.lastSeen;
    const last = edge.lastSeen ?? edge.firstSeen;
    if (first === null || last === null) return "undated";
    if (window.to !== undefined && compareTimes(first, window.to) > 0) return "fail";
    if (window.from !== undefined && compareTimes(last, window.from) < 0) return "fail";
  }
  return "pass";
}

/**
 * The query API's edge filter, for views that filter edges themselves (GraphView's global graph):
 * "pass", "fail", or the `Hidden` count an edge the filter couldn't judge belongs to.
 */
export { judge as judgeEdge, type Verdict as EdgeVerdict };

export interface QueryApi {
  neighbours(id: string, options?: Reach & EdgeFilter): Neighbourhood;
  /** The shortest path by edge count; `directed` follows edges from `from` to `to` only. */
  path(from: string, to: string, options?: { directed?: boolean } & EdgeFilter): PathResult;
  /** Node or edge ids of one kind. */
  byKind(kind: NodeKind | EdgeKind): string[];
  /** Nodes whose label, id or key holds the text: exact, then prefix, then anywhere; 50 at most by default. */
  search(text: string, options?: { limit?: number }): SearchResults;
  /** Edges that end at a node, by id. */
  backlinks(id: string): string[];
  /**
   * The edges read from one transaction, by id: what moved in it and the roles wallets played. A
   * role runs from a wallet to the transaction; this is the way on to what the transaction did.
   */
  inTransaction(signature: string): string[];
  /** Links to nothing: each placeholder with every place that links to it (./unresolved.ts). */
  unresolved(): UnresolvedLink[];
  /**
   * What the pattern rules find in the case's transfers (ADR-050), in the order each began: all of
   * it, or what is about one wallet or cites one transaction. Worked out once per index, on first
   * use, and again only after a change.
   */
  patterns(id?: string): PatternFinding[];
  run<Q extends Query>(query: Q): QueryResult<Q>;
  /**
   * Calls `listener` with the query's result now, then once per index change that touches it
   * (one batch, however many files). Returns the function that stops it.
   */
  subscribe<Q extends Query>(query: Q, listener: (result: QueryResult<Q>) => void): () => void;
  /** Tells subscriptions what an index change touched: pass each `IncrementalIndex.apply` result. */
  changed(change: IndexChange): void;
}

const NODE_KINDS = new Set<string>([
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
]);

/** What a node can be found by: its label, its id with and without the kind, and its key or path. */
function searchable(node: IndexedNode): string[] {
  const keys = [node.label, node.id, node.id.slice(node.kind.length + 1)];
  if (node.kind === "wallet" || node.kind === "token" || node.kind === "program")
    keys.push(node.address);
  else if (node.kind === "tx") keys.push(node.signature);
  else if (node.kind === "note") keys.push(node.path);
  return keys;
}

interface Subscription {
  query: Query;
  listener: (result: never) => void;
  last: unknown;
  /**
   * Node and edge ids the last result covers, to tell which changes touch it: for a
   * neighbourhood, every edge it judged too, so losing a hidden or cut-off edge counts.
   */
  covers: Set<string>;
}

export function createQueryApi(index: CaseIndex): QueryApi {
  const { graph } = index;

  /**
   * A node's edges in written order, for nodes with more edges than a capped answer has room for.
   * Kept per node until the next index change that moves an edge, then built again on demand.
   */
  const ordered = new Map<string, Step[]>();
  /** Where each listed edge's step is, by node: an edge whose fields change is updated there. */
  const listed = new Map<string, Map<string, Step>>();
  function inPlaceOrder(node: string): Step[] {
    let list = ordered.get(node);
    if (!list) {
      list = graph.mapEdges(node, (edge, attributes, source, target) => ({
        edge,
        other: source === node ? target : source,
        attributes,
      }));
      list.sort(byPlace);
      ordered.set(node, list);
      for (const step of list) {
        const at = listed.get(step.edge);
        if (at) at.set(node, step);
        else listed.set(step.edge, new Map([[node, step]]));
      }
    }
    return list;
  }

  /**
   * Edges whose fields changed in place: each node's list keeps its order and takes the new
   * fields, unless the edge's place or ends moved, which sends that node's list to be built again.
   * A transfer gaining or losing a sighting changes its fields, not its place.
   */
  function refresh(edges: readonly string[]) {
    for (const edge of edges) {
      const at = listed.get(edge);
      const ends = graph.hasEdge(edge) ? [graph.source(edge), graph.target(edge)] : [];
      const attributes = ends.length ? graph.getEdgeAttributes(edge) : undefined;
      for (const node of ends) if (ordered.has(node) && !at?.has(node)) ordered.delete(node);
      if (!at) continue;
      for (const [node, step] of at) {
        if (ordered.get(node) === undefined) {
          at.delete(node);
          continue;
        }
        const place = step.attributes.source;
        const now = attributes?.source;
        if (
          attributes &&
          ends.includes(node) &&
          now &&
          now.file === place.file &&
          now.line === place.line &&
          now.column === place.column
        )
          step.attributes = attributes;
        else ordered.delete(node);
      }
    }
  }

  /** A small node's edges in written order, sorted on the spot. */
  function placeOrder(node: string): Step[] {
    if (graph.degree(node) > 32) return inPlaceOrder(node);
    return graph
      .mapEdges(node, (edge, attributes, source, target) => ({
        edge,
        other: source === node ? target : source,
        attributes,
      }))
      .sort(byPlace);
  }

  /**
   * Walks several nodes' edges as one list in written order: a heap holds each node's next edge.
   * `visit` returns false to stop.
   */
  function inWrittenOrder(lists: Step[][], visit: (step: Step) => boolean) {
    const heap: { list: Step[]; at: number }[] = [];
    const less = (i: number, j: number) => {
      const a = heap[i] as { list: Step[]; at: number };
      const b = heap[j] as { list: Step[]; at: number };
      return byPlace(a.list[a.at] as Step, b.list[b.at] as Step) < 0;
    };
    const swap = (i: number, j: number) => {
      const t = heap[i] as { list: Step[]; at: number };
      heap[i] = heap[j] as { list: Step[]; at: number };
      heap[j] = t;
    };
    const down = (from: number) => {
      for (let i = from; ; ) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && less(l, m)) m = l;
        if (r < heap.length && less(r, m)) m = r;
        if (m === i) return;
        swap(i, m);
        i = m;
      }
    };
    for (const list of lists) if (list.length) heap.push({ list, at: 0 });
    for (let i = (heap.length >> 1) - 1; i >= 0; i--) down(i);
    while (heap.length) {
      const top = heap[0] as { list: Step[]; at: number };
      if (!visit(top.list[top.at] as Step)) return;
      top.at++;
      if (top.at === top.list.length) {
        const last = heap.pop() as { list: Step[]; at: number };
        if (!heap.length) return;
        heap[0] = last;
      }
      down(0);
    }
  }

  function walk(id: string, options: Reach & EdgeFilter) {
    const hidden: Hidden = { confidence: 0, undated: 0 };
    const judged = new Set<string>();
    if (!graph.hasNode(id))
      return { answer: { nodes: [], edges: [], hidden, truncated: false }, judged };
    const depth = options.depth ?? 1;
    const limit = options.limit ?? Number.POSITIVE_INFINITY;
    const seen = new Map<string, number>([[id, 0]]);
    const edges = new Set<string>();
    let truncated = false;

    /**
     * Adds one ring's edges that pass: all of them or, past the limit, the first in written order
     * across the whole ring. `inside` is the last ring, which only adds edges between nodes the
     * answer already holds.
     */
    const ring = (nodes: string[], level: number, inside: boolean) => {
      const room = limit - edges.size;
      const steps: Step[] = [];
      /** The edges this ring judged, while it may still undo them. */
      let trail: string[] | null = null;
      const look = (edge: string, attributes: GraphEdge, other: string) => {
        if (judged.has(edge)) return;
        if (inside && !seen.has(other)) return;
        judged.add(edge);
        trail?.push(edge);
        const verdict = judge(attributes, options);
        if (verdict === "pass") steps.push({ edge, other, attributes });
        else if (verdict !== "fail") hidden[verdict]++;
      };
      const everyEdge = (node: string) =>
        graph.forEachEdge(node, (edge, attributes, source, target) =>
          look(edge, attributes, source === node ? target : source),
        );
      let degrees = 0;
      for (const node of nodes) degrees += graph.degree(node);
      if (inside) {
        // The last ring keeps only edges between nodes already in the answer. Most often they fit:
        // walk them in any order. Once more pass than there is room for, the answer will be cut
        // off: undo, and walk the ring in written order instead, stopping when the room is full.
        const before = { ...hidden };
        const marked: string[] = [];
        trail = marked;
        const hubs = new Map<string, Step[]>();
        /** A hub's edges to the answer's nodes, asked for one by one rather than walking them all. */
        const hubEdges = (node: string) => {
          let own = hubs.get(node);
          if (!own) {
            const list: Step[] = [];
            for (const other of seen.keys()) {
              const add = (edge: string, attributes: GraphEdge) =>
                list.push({ edge, other, attributes });
              graph.forEachEdge(node, other, add);
              if (other !== node) graph.forEachEdge(other, node, add);
            }
            own = list;
            hubs.set(node, own);
          }
          return own;
        };
        const isHub = (node: string) => graph.degree(node) > seen.size * 4;
        let crowded = false;
        for (const node of nodes) {
          if (isHub(node))
            for (const step of hubEdges(node)) look(step.edge, step.attributes, step.other);
          else everyEdge(node);
          if (steps.length > room) {
            crowded = true;
            break;
          }
        }
        trail = null;
        if (crowded) {
          for (const edge of marked) judged.delete(edge);
          Object.assign(hidden, before);
          steps.length = 0;
          inWrittenOrder(
            nodes.map((node) => (isHub(node) ? hubEdges(node).sort(byPlace) : placeOrder(node))),
            (step) => {
              look(step.edge, step.attributes, step.other);
              return steps.length <= room;
            },
          );
          if (steps.length > room) {
            steps.length = room;
            truncated = true;
          }
        }
      } else if (degrees <= room) for (const node of nodes) everyEdge(node);
      else {
        // More edges than room: walk the whole ring's edges in written order and stop one past
        // the room, which says whether anything was left out.
        inWrittenOrder(nodes.map(placeOrder), (step) => {
          look(step.edge, step.attributes, step.other);
          return steps.length <= room;
        });
        if (steps.length > room) {
          steps.length = room;
          truncated = true;
        }
      }
      const next: string[] = [];
      for (const { edge, other } of steps) {
        edges.add(edge);
        if (!seen.has(other)) {
          seen.set(other, level);
          next.push(other);
        }
      }
      return next;
    };

    let frontier = [id];
    for (let level = 1; level <= depth && frontier.length && !truncated; level++)
      frontier = ring(frontier, level, false);
    // Edges between nodes of the last ring were never walked from both ends; they belong too.
    if (!truncated && frontier.length) ring(frontier, depth, true);
    const nodes = [...seen]
      .map(([node, level]) => ({ id: node, depth: level }))
      .sort((a, b) => a.depth - b.depth || byText(a.id, b.id));
    return { answer: { nodes, edges: [...edges].sort(byText), hidden, truncated }, judged };
  }

  function neighbours(id: string, options: Reach & EdgeFilter = {}): Neighbourhood {
    return walk(id, options).answer;
  }

  function path(
    from: string,
    to: string,
    options: { directed?: boolean } & EdgeFilter = {},
  ): PathResult {
    const hidden: Hidden = { confidence: 0, undated: 0 };
    if (!graph.hasNode(from) || !graph.hasNode(to)) return { path: null, hidden };
    if (from === to) return { path: { nodes: [from], edges: [] }, hidden };
    // Breadth first, each node's edges in id order, so a tie always picks the same path.
    const came = new Map<string, { node: string; edge: string } | null>([[from, null]]);
    let frontier = [from];
    while (frontier.length && !came.has(to)) {
      const next: string[] = [];
      for (const node of frontier) {
        const steps: [edge: string, other: string][] = [];
        const take = (edge: string, attributes: GraphEdge, source: string, target: string) => {
          const verdict = judge(attributes, options);
          if (verdict === "pass") steps.push([edge, source === node ? target : source]);
          else if (verdict !== "fail") hidden[verdict]++;
        };
        if (options.directed) graph.forEachOutEdge(node, take);
        else graph.forEachEdge(node, take);
        steps.sort((a, b) => byText(a[0], b[0]));
        for (const [edge, other] of steps) {
          if (came.has(other)) continue;
          came.set(other, { node, edge });
          next.push(other);
        }
      }
      frontier = next.sort(byText);
    }
    if (!came.has(to)) return { path: null, hidden };
    const nodes = [to];
    const edges: string[] = [];
    for (let step = came.get(to); step; step = came.get(step.node)) {
      nodes.push(step.node);
      edges.push(step.edge);
    }
    return { path: { nodes: nodes.reverse(), edges: edges.reverse() }, hidden };
  }

  function byKind(kind: NodeKind | EdgeKind): string[] {
    const ids = NODE_KINDS.has(kind)
      ? index.nodesByKind.get(kind as NodeKind)
      : index.edgesByKind.get(kind as EdgeKind);
    return [...(ids ?? [])].sort(byText);
  }

  function search(text: string, options: { limit?: number } = {}): SearchResults {
    const needle = text.trim().toLowerCase();
    if (!needle) return { hits: [], truncated: false };
    const ranked: [rank: number, hit: SearchHit][] = [];
    graph.forEachNode((id, node) => {
      let rank = 3;
      for (const key of searchable(node)) {
        const value = key.toLowerCase();
        if (value === needle) rank = 0;
        else if (rank > 1 && value.startsWith(needle)) rank = 1;
        else if (rank > 2 && value.includes(needle)) rank = 2;
        if (rank === 0) break;
      }
      if (rank < 3) ranked.push([rank, { id, kind: node.kind, label: node.label }]);
    });
    ranked.sort(
      (a, b) => a[0] - b[0] || byText(a[1].label, b[1].label) || byText(a[1].id, b[1].id),
    );
    const limit = options.limit ?? 50;
    return {
      hits: ranked.slice(0, limit).map(([, hit]) => hit),
      truncated: ranked.length > limit,
    };
  }

  function backlinks(id: string): string[] {
    return graph.hasNode(id) ? graph.inEdges(id).sort(byText) : [];
  }

  /** Edges by the transaction they were read from, built on first use until the next change. */
  let byTx: Map<string, string[]> | null = null;
  function inTransaction(signature: string): string[] {
    if (!byTx) {
      const built = new Map<string, string[]>();
      for (const kind of CHAIN_EDGE_KINDS)
        for (const id of index.edgesByKind.get(kind) ?? []) {
          if (!graph.hasEdge(id)) continue;
          const tx = (graph.getEdgeAttributes(id) as { tx: string | null }).tx;
          if (tx === null) continue;
          const list = built.get(tx);
          if (list) list.push(id);
          else built.set(tx, [id]);
        }
      byTx = built;
    }
    return [...(byTx.get(signature) ?? [])].sort(byText);
  }

  /** Findings by each wallet they are about and each transaction they cite, until the next change. */
  let byNode: { of: readonly PatternFinding[]; at: Map<string, PatternFinding[]> } | null = null;
  function patterns(id?: string): PatternFinding[] {
    const all = patternsOf(index);
    if (id === undefined) return [...all];
    if (byNode?.of !== all) {
      const at = new Map<string, PatternFinding[]>();
      for (const finding of all)
        for (const node of [
          ...finding.subjects,
          ...finding.txs.map((tx) => nodeId.tx(finding.chain, tx)),
        ]) {
          const list = at.get(node);
          if (list) list.push(finding);
          else at.set(node, [finding]);
        }
      byNode = { of: all, at };
    }
    return [...(byNode.at.get(id) ?? [])];
  }

  /** Runs a query; for a neighbourhood, also the edges it judged. */
  function answer(q: Query): { result: unknown; judged?: Set<string> } {
    if (q.type === "neighbours") {
      const { answer: result, judged } = walk(q.id, q);
      return { result, judged };
    }
    return { result: run(q) };
  }

  function run<Q extends Query>(query: Q): QueryResult<Q> {
    const q = query as Query;
    let result: unknown;
    if (q.type === "neighbours") result = neighbours(q.id, q);
    else if (q.type === "path") result = path(q.from, q.to, q);
    else if (q.type === "byKind") result = byKind(q.kind);
    else if (q.type === "search") result = search(q.text, q);
    else if (q.type === "inTransaction") result = inTransaction(q.signature);
    else if (q.type === "unresolved") result = unresolvedLinks(index);
    else if (q.type === "patterns") result = patterns(q.id);
    else result = backlinks(q.id);
    return result as QueryResult<Q>;
  }

  /** Every node and edge id a result names or judged, plus the ids it was asked about. */
  function covers(query: Query, result: unknown, judged?: Set<string>): Set<string> {
    const ids = new Set<string>(judged);
    if (query.type === "neighbours" || query.type === "backlinks") ids.add(query.id);
    if (query.type === "path") {
      ids.add(query.from);
      ids.add(query.to);
    }
    if (query.type === "unresolved")
      for (const link of result as UnresolvedLink[]) {
        ids.add(link.id);
        for (const edge of link.edges) ids.add(edge);
      }
    else if (query.type === "patterns")
      for (const finding of result as PatternFinding[])
        for (const id of [...finding.subjects, ...finding.edges]) ids.add(id);
    else if (Array.isArray(result)) for (const item of result as string[]) ids.add(item);
    else if (query.type === "search")
      for (const hit of (result as SearchResults).hits) ids.add(hit.id);
    else if (query.type === "path") {
      const found = (result as PathResult).path;
      for (const id of [...(found?.nodes ?? []), ...(found?.edges ?? [])]) ids.add(id);
    } else if (query.type === "neighbours") {
      const shape = result as Neighbourhood;
      for (const node of shape.nodes) ids.add(node.id);
      for (const edge of shape.edges) ids.add(edge);
    }
    return ids;
  }

  /** Whether a change can alter a query's answer: cheap, and never wrong in the "no" direction. */
  function touches(subscription: Subscription, change: IndexChange): boolean {
    const { query, covers: known } = subscription;
    const all = [
      ...change.nodes.added,
      ...change.nodes.changed,
      ...change.nodes.removed,
      ...change.edges.added,
      ...change.edges.changed,
      ...change.edges.removed,
    ];
    if (all.some((id) => known.has(id))) return true;
    const edgesMoved =
      change.edges.added.length + change.edges.changed.length + change.edges.removed.length > 0;
    if (query.type === "neighbours" || query.type === "backlinks") {
      // A new or changed edge matters when it reaches a node the answer holds.
      return [...change.edges.added, ...change.edges.changed].some((edge) => {
        if (!graph.hasEdge(edge)) return false;
        return known.has(graph.source(edge)) || known.has(graph.target(edge));
      });
    }
    if (query.type === "path" || query.type === "inTransaction") return edgesMoved;
    // A wallet's note says what part it plays and what it held, which the rules read too.
    if (query.type === "patterns")
      return edgesMoved || change.nodes.changed.some((id) => id.startsWith("wallet:"));
    if (query.type === "unresolved")
      return [...change.nodes.added, ...change.nodes.changed, ...change.nodes.removed].some((id) =>
        id.startsWith("unresolved:"),
      );
    if (query.type === "byKind") {
      const ids = NODE_KINDS.has(query.kind) ? change.nodes : change.edges;
      return ids.added.length + ids.removed.length > 0;
    }
    return (
      change.nodes.added.length + change.nodes.changed.length + change.nodes.removed.length > 0
    );
  }

  const subscriptions = new Set<Subscription>();

  return {
    neighbours,
    path,
    byKind,
    search,
    backlinks,
    inTransaction,
    unresolved: () => unresolvedLinks(index),
    patterns,
    run,
    subscribe(query, listener) {
      const { result: last, judged } = answer(query);
      const subscription: Subscription = {
        query,
        listener: listener as (result: never) => void,
        last,
        covers: covers(query, last, judged),
      };
      subscriptions.add(subscription);
      listener(last as QueryResult<typeof query>);
      return () => subscriptions.delete(subscription);
    },
    changed(change) {
      if (change.edges.added.length + change.edges.removed.length) {
        ordered.clear();
        listed.clear();
      } else refresh(change.edges.changed);
      if (change.edges.added.length + change.edges.changed.length + change.edges.removed.length)
        byTx = null;
      for (const subscription of [...subscriptions]) {
        if (!subscriptions.has(subscription) || !touches(subscription, change)) continue;
        const before = subscription.covers;
        const { result, judged } = answer(subscription.query);
        const after = covers(subscription.query, result, judged);
        // The id checks first: a changed id the answer holds is news without comparing answers.
        const same =
          ![...change.nodes.changed, ...change.edges.changed].some((id) => after.has(id)) &&
          ![
            ...change.nodes.added,
            ...change.nodes.removed,
            ...change.edges.added,
            ...change.edges.removed,
          ].some((id) => before.has(id) || after.has(id)) &&
          written(result) === written(subscription.last);
        subscription.last = result;
        subscription.covers = after;
        if (!same) subscription.listener(result as never);
      }
    },
  };
}
