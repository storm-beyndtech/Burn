import type { ConfidenceWord, StatedConfidence, Tier } from "../schema/primitives";
import type { IndexChange } from "./incremental";
import type { CaseIndex, IndexedNode } from "./index";
import type { EdgeKind, GraphEdge, NodeKind } from "./types";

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
  /** Only these tiers (observed, derived, hypothesis). */
  tiers?: Tier[];
  /**
   * At least this confidence. A number compares with numbers, a word with words
   * (low < medium < high); ADR-031 never turns one into the other.
   */
  minConfidence?: StatedConfidence;
  /**
   * Transfers (funds, signs-for) seen inside this window, ISO times, either end open. Other edges
   * aren't events in time and pass.
   */
  timeWindow?: { from?: string; to?: string };
}

/** Edges a filter left out because it couldn't judge them. */
export interface Hidden {
  /** Confidence stated in the other form (a word against a number, or a number against a word). */
  confidence: number;
  /** Transfers with no time, against a time window. */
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

export interface SearchHit {
  id: string;
  kind: NodeKind;
  label: string;
}

export type Query =
  | ({ type: "neighbours"; id: string } & Reach & EdgeFilter)
  | ({ type: "path"; from: string; to: string; directed?: boolean } & EdgeFilter)
  | { type: "byKind"; kind: NodeKind | EdgeKind }
  | { type: "search"; text: string; limit?: number }
  | { type: "backlinks"; id: string };

export type QueryResult<Q extends Query> = Q extends { type: "neighbours" }
  ? Neighbourhood
  : Q extends { type: "path" }
    ? GraphPath | null
    : Q extends { type: "byKind" }
      ? string[]
      : Q extends { type: "search" }
        ? SearchHit[]
        : string[];

const WORDS: Record<ConfidenceWord, number> = { low: 0, medium: 1, high: 2 };
const TIMED = new Set<EdgeKind>(["funds", "signs-for"]);
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

type Verdict = "pass" | "fail" | keyof Hidden;

interface Step {
  edge: string;
  other: string;
  source: GraphEdge["source"];
}

/** Where an edge is written: file, line, column, then id. Numbers compare fast on a hub. */
const byPlace = (a: Step, b: Step) =>
  (a.source.file === b.source.file ? 0 : byText(a.source.file, b.source.file)) ||
  a.source.line - b.source.line ||
  a.source.column - b.source.column ||
  byText(a.edge, b.edge);

function judge(edge: GraphEdge, filter: EdgeFilter): Verdict {
  if (filter.kinds && !filter.kinds.includes(edge.kind)) return "fail";
  if (filter.tiers && !filter.tiers.includes(edge.tier)) return "fail";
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
    if (window.to !== undefined && Date.parse(first) > Date.parse(window.to)) return "fail";
    if (window.from !== undefined && Date.parse(last) < Date.parse(window.from)) return "fail";
  }
  return "pass";
}

export interface QueryApi {
  neighbours(id: string, options?: Reach & EdgeFilter): Neighbourhood;
  /** The shortest path by edge count; `directed` follows edges from `from` to `to` only. */
  path(from: string, to: string, options?: { directed?: boolean } & EdgeFilter): GraphPath | null;
  /** Node or edge ids of one kind. */
  byKind(kind: NodeKind | EdgeKind): string[];
  /** Nodes whose label, id or key holds the text: exact, then prefix, then anywhere. */
  search(text: string, options?: { limit?: number }): SearchHit[];
  /** Edges that end at a node, by id. */
  backlinks(id: string): string[];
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

/** What a node can be found by: its label, its id after the kind, and its key or path. */
function searchable(node: IndexedNode): string[] {
  const keys = [node.label, node.id.slice(node.kind.length + 1)];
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
  /** Node and edge ids the last result covers, to tell which changes touch it. */
  covers: Set<string>;
}

export function createQueryApi(index: CaseIndex): QueryApi {
  const { graph } = index;

  /**
   * A node's edges in written order, for nodes with more edges than a capped answer has room for.
   * Kept per node until the next index change that moves an edge, then built again on demand.
   */
  const ordered = new Map<string, Step[]>();
  function inPlaceOrder(node: string): Step[] {
    let list = ordered.get(node);
    if (!list) {
      list = graph.mapEdges(node, (edge, attributes, source, target) => ({
        edge,
        other: source === node ? target : source,
        source: attributes.source,
      }));
      list.sort(byPlace);
      ordered.set(node, list);
    }
    return list;
  }

  function neighbours(id: string, options: Reach & EdgeFilter = {}): Neighbourhood {
    const hidden: Hidden = { confidence: 0, undated: 0 };
    if (!graph.hasNode(id)) return { nodes: [], edges: [], hidden, truncated: false };
    const depth = options.depth ?? 1;
    const limit = options.limit ?? Number.POSITIVE_INFINITY;
    const seen = new Map<string, number>([[id, 0]]);
    const edges = new Set<string>();
    const judged = new Set<string>();
    let truncated = false;

    /** Adds a node's edges that pass, all of them or, past the limit, the lowest ids. */
    const take = (node: string, level: number, inside: boolean) => {
      const room = limit - edges.size;
      const steps: Step[] = [];
      const look = (edge: string, attributes: GraphEdge, other: string) => {
        if (judged.has(edge)) return;
        // The last ring only adds the edges between nodes already in the answer.
        if (inside && !seen.has(other)) return;
        judged.add(edge);
        const verdict = judge(attributes, options);
        if (verdict === "pass") steps.push({ edge, other, source: attributes.source });
        else if (verdict !== "fail") hidden[verdict]++;
      };
      const degree = graph.degree(node);
      if (inside && degree > seen.size * 4) {
        // A hub on the last ring: ask for its edges to the answer's nodes, not walk all of them.
        for (const other of seen.keys()) {
          for (const edge of graph.edges(node, other))
            look(edge, graph.getEdgeAttributes(edge), other);
          if (other !== node)
            for (const edge of graph.edges(other, node))
              look(edge, graph.getEdgeAttributes(edge), other);
        }
        if (steps.length > room) {
          steps.sort(byPlace);
          steps.length = room;
          truncated = true;
        }
      } else if (degree <= room) {
        graph.forEachEdge(node, (edge, attributes, source, target) =>
          look(edge, attributes, source === node ? target : source),
        );
      } else {
        // More edges than room: walk them in written order and stop one past the room, which
        // says whether anything was left out.
        for (const step of inPlaceOrder(node)) {
          look(step.edge, graph.getEdgeAttributes(step.edge), step.other);
          if (steps.length > room) break;
        }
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
    for (let level = 1; level <= depth && frontier.length && !truncated; level++) {
      const next: string[] = [];
      for (const node of frontier.sort(byText)) {
        next.push(...take(node, level, false));
        if (truncated) break;
      }
      frontier = next;
    }
    // Edges between nodes of the last ring were never walked from both ends; they belong too.
    if (!truncated) {
      for (const node of frontier.sort(byText)) {
        take(node, depth, true);
        if (truncated) break;
      }
    }
    const nodes = [...seen]
      .map(([node, level]) => ({ id: node, depth: level }))
      .sort((a, b) => a.depth - b.depth || byText(a.id, b.id));
    return { nodes, edges: [...edges].sort(byText), hidden, truncated };
  }

  function path(
    from: string,
    to: string,
    options: { directed?: boolean } & EdgeFilter = {},
  ): GraphPath | null {
    if (!graph.hasNode(from) || !graph.hasNode(to)) return null;
    if (from === to) return { nodes: [from], edges: [] };
    // Breadth first, each node's edges in id order, so a tie always picks the same path.
    const came = new Map<string, { node: string; edge: string } | null>([[from, null]]);
    let frontier = [from];
    while (frontier.length && !came.has(to)) {
      const next: string[] = [];
      for (const node of frontier) {
        const steps: [edge: string, other: string][] = [];
        const take = (edge: string, attributes: GraphEdge, source: string, target: string) => {
          if (judge(attributes, options) !== "pass") return;
          steps.push([edge, source === node ? target : source]);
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
    if (!came.has(to)) return null;
    const nodes = [to];
    const edges: string[] = [];
    for (let step = came.get(to); step; step = came.get(step.node)) {
      nodes.push(step.node);
      edges.push(step.edge);
    }
    return { nodes: nodes.reverse(), edges: edges.reverse() };
  }

  function byKind(kind: NodeKind | EdgeKind): string[] {
    const ids = NODE_KINDS.has(kind)
      ? index.nodesByKind.get(kind as NodeKind)
      : index.edgesByKind.get(kind as EdgeKind);
    return [...(ids ?? [])].sort(byText);
  }

  function search(text: string, options: { limit?: number } = {}): SearchHit[] {
    const needle = text.trim().toLowerCase();
    if (!needle) return [];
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
    return ranked.slice(0, options.limit ?? 50).map(([, hit]) => hit);
  }

  function backlinks(id: string): string[] {
    return graph.hasNode(id) ? graph.inEdges(id).sort(byText) : [];
  }

  function run<Q extends Query>(query: Q): QueryResult<Q> {
    const q = query as Query;
    let result: unknown;
    if (q.type === "neighbours") result = neighbours(q.id, q);
    else if (q.type === "path") result = path(q.from, q.to, q);
    else if (q.type === "byKind") result = byKind(q.kind);
    else if (q.type === "search") result = search(q.text, q);
    else result = backlinks(q.id);
    return result as QueryResult<Q>;
  }

  /** Every node and edge id a result names, plus the ids it was asked about. */
  function covers(query: Query, result: unknown): Set<string> {
    const ids = new Set<string>();
    if (query.type === "neighbours" || query.type === "backlinks") ids.add(query.id);
    if (query.type === "path") {
      ids.add(query.from);
      ids.add(query.to);
    }
    if (Array.isArray(result))
      for (const item of result) ids.add(typeof item === "string" ? item : (item as SearchHit).id);
    else if (result && typeof result === "object") {
      const shape = result as { nodes: (string | { id: string })[]; edges: string[] };
      for (const node of shape.nodes) ids.add(typeof node === "string" ? node : node.id);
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
    if (query.type === "path") return edgesMoved;
    if (query.type === "byKind") {
      const ids = NODE_KINDS.has(query.kind) ? change.nodes : change.edges;
      return ids.added.length + ids.removed.length > 0;
    }
    return change.nodes.added.length + change.nodes.changed.length > 0;
  }

  const subscriptions = new Set<Subscription>();

  return {
    neighbours,
    path,
    byKind,
    search,
    backlinks,
    run,
    subscribe(query, listener) {
      const last = run(query);
      const subscription: Subscription = {
        query,
        listener: listener as (result: never) => void,
        last,
        covers: covers(query, last),
      };
      subscriptions.add(subscription);
      listener(last);
      return () => subscriptions.delete(subscription);
    },
    changed(change) {
      if (change.edges.added.length + change.edges.changed.length + change.edges.removed.length)
        ordered.clear();
      for (const subscription of [...subscriptions]) {
        if (!subscriptions.has(subscription) || !touches(subscription, change)) continue;
        const before = subscription.covers;
        const result = run(subscription.query);
        const after = covers(subscription.query, result);
        const same =
          JSON.stringify(result) === JSON.stringify(subscription.last) &&
          ![...change.nodes.changed, ...change.edges.changed].some((id) => after.has(id)) &&
          ![
            ...change.nodes.added,
            ...change.nodes.removed,
            ...change.edges.added,
            ...change.edges.removed,
          ].some((id) => before.has(id) || after.has(id));
        subscription.last = result;
        subscription.covers = after;
        if (!same) subscription.listener(result as never);
      }
    },
  };
}
