import { MultiDirectedGraph } from "graphology";
import type { CaseGraph, CaseIndex, IndexedNode } from "./index";
import type { EdgeKind, GraphEdge, NodeKind } from "./types";

/**
 * A case index as plain data: what a worker posts to the main thread, so the page gets the index
 * without building it (BW-06-19). Structured clone copies it; it holds no class, Map or Set.
 */
export interface IndexSnapshot {
  graph: ReturnType<CaseGraph["export"]>;
  nodesByKind: [NodeKind, string[]][];
  edgesByKind: [EdgeKind, string[]][];
  files: [string, { nodes: string[]; edges: string[] }][];
  problems: CaseIndex["problems"];
}

/** The index as plain data, ready to post. */
export function snapshotIndex(index: CaseIndex): IndexSnapshot {
  return {
    graph: index.graph.export(),
    nodesByKind: [...index.nodesByKind].map(([kind, ids]) => [kind, [...ids]]),
    edgesByKind: [...index.edgesByKind].map(([kind, ids]) => [kind, [...ids]]),
    files: [...index.files].map(([path, put]) => [
      path,
      { nodes: [...put.nodes], edges: [...put.edges] },
    ]),
    problems: index.problems.map((problem) => ({ ...problem, source: { ...problem.source } })),
  };
}

/** The index a snapshot was taken of: the same nodes, edges, keys and lookups. */
export function restoreIndex(snapshot: IndexSnapshot): CaseIndex {
  return {
    graph: MultiDirectedGraph.from<IndexedNode, GraphEdge>(snapshot.graph),
    nodesByKind: new Map(snapshot.nodesByKind.map(([kind, ids]) => [kind, new Set(ids)])),
    edgesByKind: new Map(snapshot.edgesByKind.map(([kind, ids]) => [kind, new Set(ids)])),
    files: new Map(
      snapshot.files.map(([path, put]) => [path, { nodes: [...put.nodes], edges: [...put.edges] }]),
    ),
    problems: snapshot.problems.map((problem) => ({ ...problem, source: { ...problem.source } })),
  };
}
