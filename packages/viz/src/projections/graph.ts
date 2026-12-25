import {
  type CaseIndex,
  type EdgeFilter,
  type EdgeKind,
  type GraphEdge,
  type Hidden,
  type IndexedNode,
  judgeEdge,
  type NodeKind,
  type QueryApi,
  type Standing,
  standingOf,
} from "@burn/case-model";

/**
 * BW-06-10: the projection GraphView draws (09-visualization). Global is the whole index; local is
 * the neighbourhood of the selection, 1 to 3 rings deep. Both honour the view's filters: node kinds
 * here, and the query API's edge filter (kinds, tiers, minimum confidence, time window), so the
 * graph never filters an edge differently from a query.
 */
export interface GraphFilter extends EdgeFilter {
  /** Only these node kinds; every kind when absent. */
  nodeKinds?: NodeKind[];
}

export interface GraphViewNode {
  id: string;
  kind: NodeKind;
  label: string;
  /** Rings from the nearest centre in a local graph; null in the global graph. */
  depth: number | null;
  /** The part the case says a wallet plays (ADR-046). */
  part?: string;
}

export interface GraphViewEdge {
  id: string;
  kind: EdgeKind;
  from: string;
  to: string;
  tier: Standing;
  /** A transfer the case calls dust (ADR-046). */
  dust?: true;
}

export interface GraphProjection {
  nodes: GraphViewNode[];
  edges: GraphViewEdge[];
  /** Edges the filter couldn't judge, counted so the gap shows. */
  hidden: Hidden;
  /** A local graph stopped at its edge limit: there is more beyond it. */
  truncated: boolean;
}

export type LocalDepth = 1 | 2 | 3;

/** The most edges a local graph asks for (memory budget: depth 2 holds 20ms at this cap). */
export const LOCAL_EDGE_LIMIT = 2000;

const partOf = (node: IndexedNode) =>
  node.kind === "wallet" && node.part !== undefined ? { part: node.part } : undefined;
const dustOf = (edge: GraphEdge) =>
  edge.kind === "funds" && edge.dust ? ({ dust: true } as const) : undefined;

const edgeFilterOf = ({ nodeKinds: _, ...edges }: GraphFilter): EdgeFilter => edges;

/** The whole index, less the node kinds the filter leaves out and the edges it fails. */
export function projectGlobal(index: CaseIndex, filter: GraphFilter = {}): GraphProjection {
  const { graph } = index;
  const kinds = filter.nodeKinds ? new Set<string>(filter.nodeKinds) : null;
  const edgeFilter = edgeFilterOf(filter);
  const nodes: GraphViewNode[] = [];
  const shown = new Set<string>();
  graph.forEachNode((id, node) => {
    if (kinds && !kinds.has(node.kind)) return;
    shown.add(id);
    nodes.push({ id, kind: node.kind, label: node.label, depth: null, ...partOf(node) });
  });
  const edges: GraphViewEdge[] = [];
  const hidden: Hidden = { confidence: 0, undated: 0 };
  // Looked up once: through the package's exports it costs a dense case a tenth of its time.
  const standing = standingOf;
  graph.forEachEdge((id, edge) => {
    const { kind, from, to } = edge;
    if (!shown.has(from) || !shown.has(to)) return;
    const verdict = judgeEdge(edge, edgeFilter);
    if (verdict === "pass") {
      // Only money and co-signing can be reported: the rest of the links needn't be asked.
      const tier = kind === "funds" || kind === "cosigns" ? standing(edge) : edge.tier;
      edges.push({ id, kind, from, to, tier, ...dustOf(edge) });
    } else if (verdict !== "fail") hidden[verdict]++;
  });
  return { nodes, edges, hidden, truncated: false };
}

/**
 * The neighbourhood of each centre, merged: every node at its nearest depth, centres first. Node
 * kinds are filtered after the walk, so a hidden kind still connects what is shown through it.
 */
export function projectLocal(
  api: QueryApi,
  index: CaseIndex,
  centres: readonly string[],
  depth: LocalDepth,
  filter: GraphFilter = {},
  limit = LOCAL_EDGE_LIMIT,
): GraphProjection {
  const { graph } = index;
  const kinds = filter.nodeKinds ? new Set<string>(filter.nodeKinds) : null;
  const depths = new Map<string, number>();
  const edgeIds = new Set<string>();
  const hidden: Hidden = { confidence: 0, undated: 0 };
  let truncated = false;
  for (const centre of centres) {
    if (!graph.hasNode(centre)) continue;
    const reach = api.neighbours(centre, { depth, limit, ...edgeFilterOf(filter) });
    for (const { id, depth: ring } of reach.nodes) {
      const known = depths.get(id);
      if (known === undefined || ring < known) depths.set(id, ring);
    }
    for (const id of reach.edges) edgeIds.add(id);
    hidden.confidence += reach.hidden.confidence;
    hidden.undated += reach.hidden.undated;
    truncated ||= reach.truncated;
  }
  const centreSet = new Set(centres);
  const nodes: GraphViewNode[] = [];
  for (const [id, ring] of depths) {
    const node = graph.getNodeAttributes(id);
    if (kinds && !kinds.has(node.kind) && !centreSet.has(id)) continue;
    nodes.push({ id, kind: node.kind, label: node.label, depth: ring, ...partOf(node) });
  }
  nodes.sort((a, b) => (a.depth ?? 0) - (b.depth ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const shown = new Set(nodes.map((node) => node.id));
  const edges: GraphViewEdge[] = [];
  for (const id of edgeIds) {
    const edge = graph.getEdgeAttributes(id);
    if (shown.has(edge.from) && shown.has(edge.to)) {
      const { kind, from, to } = edge;
      edges.push({ id, kind, from, to, tier: standingOf(edge), ...dustOf(edge) });
    }
  }
  return { nodes, edges, hidden, truncated };
}
