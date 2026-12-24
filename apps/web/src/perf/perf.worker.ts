import { buildIndex, type IndexSnapshot, snapshotIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { deskSlice, SAMPLE_SEED } from "../case";
import { DESK, GRAPH_EDGES, GRAPH_NODES, type PerfMessage, type PerfView } from "./case";

/**
 * Builds the perf harness's case off the page's thread and posts a snapshot of its index. The map
 * gets the whole launch desk; the graph gets the desk cut to 08-guardrails' 20,000 nodes and 60,000
 * edges: its best-connected nodes and the first edges between them, so the shape stays the desk's.
 * `desk` is the case as the app opens it, for either view.
 */
// Which case comes in the worker's name, not a message: importing @burn/case-model registers its
// index host's message handler in every worker (graph/index.worker.ts), which would answer one.
const scope = globalThis as unknown as { name: string; postMessage(message: PerfMessage): void };

/** The snapshot less every node but `nodes` of the best-connected, and edges past `edges`. */
function cut(snapshot: IndexSnapshot, nodes: number, edges: number): IndexSnapshot {
  const degree = new Map<string, number>();
  for (const edge of snapshot.graph.edges) {
    degree.set(edge.source, (degree.get(edge.source) ?? 0) + 1);
    degree.set(edge.target, (degree.get(edge.target) ?? 0) + 1);
  }
  const ranked = [...snapshot.graph.nodes].sort(
    (a, b) => (degree.get(b.key) ?? 0) - (degree.get(a.key) ?? 0),
  );
  const keptNodes = ranked.slice(0, nodes);
  const nodeIds = new Set(keptNodes.map((node) => node.key));
  const keptEdges = snapshot.graph.edges
    .filter((edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target))
    .slice(0, edges);
  const edgeIds = new Set(keptEdges.map((edge) => edge.key));
  return {
    graph: { ...snapshot.graph, nodes: keptNodes, edges: keptEdges },
    nodesByKind: snapshot.nodesByKind.map(([kind, ids]) => [
      kind,
      ids.filter((id) => nodeIds.has(id)),
    ]),
    edgesByKind: snapshot.edgesByKind.map(([kind, ids]) => [
      kind,
      ids.filter((id) => edgeIds.has(id)),
    ]),
    files: snapshot.files.map(([path, put]) => [
      path,
      {
        nodes: put.nodes.filter((id) => nodeIds.has(id)),
        edges: put.edges.filter((id) => edgeIds.has(id)),
      },
    ]),
    problems: [],
  };
}

/** The node with the most edges: where the graph's local view opens. */
function hubOf(snapshot: IndexSnapshot): string {
  const degree = new Map<string, number>();
  for (const edge of snapshot.graph.edges) {
    degree.set(edge.source, (degree.get(edge.source) ?? 0) + 1);
    degree.set(edge.target, (degree.get(edge.target) ?? 0) + 1);
  }
  let hub = "";
  for (const [id, count] of degree) if (count > (degree.get(hub) ?? 0)) hub = id;
  return hub;
}

async function load(which: PerfView | typeof DESK): Promise<PerfMessage> {
  try {
    const files = await generateLaunchDesk(SAMPLE_SEED);
    const whole = snapshotIndex(buildIndex(which === DESK ? deskSlice(files) : files));
    const snapshot = which === "graph" ? cut(whole, GRAPH_NODES, GRAPH_EDGES) : whole;
    return { type: "loaded", snapshot, hub: hubOf(snapshot) };
  } catch (error) {
    return {
      type: "failed",
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

void load(scope.name === "map" || scope.name === DESK ? scope.name : "graph").then((message) =>
  scope.postMessage(message),
);
