import { MultiDirectedGraph } from "graphology";
import type { CaseSource } from "../sources/CaseSource";
import { type Extraction, extractFile, extractTransfers, isTransferTable } from "./extract";
import {
  type EdgeKind,
  type GraphEdge,
  type GraphNode,
  type NodeKind,
  nodeId,
  type SourcePosition,
} from "./types";

/**
 * The knowledge-graph index (ADR-019): every case file run through its extractor, merged into one
 * graphology MultiDirectedGraph, with names resolved across files and lookups by kind. The same
 * files always give the same graph, in the same order.
 */

/** A node as the index holds it: what its first file said, plus everywhere it was seen. */
export type IndexedNode = GraphNode & { sources: SourcePosition[] };
export type CaseGraph = MultiDirectedGraph<IndexedNode, GraphEdge>;

export interface CaseFile {
  path: string;
  content: string;
}

export interface CaseIndex {
  graph: CaseGraph;
  nodesByKind: Map<NodeKind, Set<string>>;
  edgesByKind: Map<EdgeKind, Set<string>>;
  /** What each file put in the index, for incremental updates (BW-04-13). */
  files: Map<string, { nodes: string[]; edges: string[] }>;
  problems: Extraction["problems"];
}

/** Notes first, then everything else, each group by path: notes' labels win over tables'. */
const fileOrder = (a: CaseFile, b: CaseFile) => {
  const noteA = /\.(md|markdown)$/i.test(a.path) ? 0 : 1;
  const noteB = /\.(md|markdown)$/i.test(b.path) ? 0 : 1;
  return noteA - noteB || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
};

/**
 * What a link name points at. Records by id first (`OBS-001`), then notes by path without the
 * extension (`notes/funding`), then notes by file name, case-insensitively as Obsidian does (the
 * shortest path wins a tie), then transactions by signature and wallets by address.
 */
function resolver(nodes: Map<string, IndexedNode>): (name: string) => string | undefined {
  const records = new Map<string, string>();
  const paths = new Map<string, string>();
  const stems = new Map<string, { id: string; path: string }>();
  const keys = new Map<string, string>();
  for (const node of nodes.values()) {
    if (node.kind === "observation" || node.kind === "hypothesis") {
      const id = node.id.slice(node.kind.length + 1);
      if (!records.has(id)) records.set(id, node.id);
    } else if (node.kind === "note") {
      const bare = node.path.replace(/\.(md|markdown)$/i, "");
      paths.set(bare.toLowerCase(), node.id);
      const stem = bare.replace(/^.*\//, "").toLowerCase();
      const known = stems.get(stem);
      if (
        !known ||
        node.path.length < known.path.length ||
        (node.path.length === known.path.length && node.path < known.path)
      ) {
        stems.set(stem, { id: node.id, path: node.path });
      }
    } else if (node.kind === "tx") {
      keys.set(node.signature, node.id);
    } else if (node.kind === "wallet" || node.kind === "token" || node.kind === "program") {
      if (!keys.has(node.address)) keys.set(node.address, node.id);
    }
  }
  return (name) => {
    const bare = name.replace(/\.(md|markdown)$/i, "");
    return (
      records.get(name) ??
      paths.get(bare.toLowerCase()) ??
      stems.get(bare.toLowerCase())?.id ??
      keys.get(name)
    );
  };
}

const UNRESOLVED = "unresolved:";

/** Work items between pauses while assembling. */
const STEP = 1_000;

/** Merges extractions, in file order, into an index, pausing (yield) every few thousand items. */
function* assemble(extractions: [path: string, Extraction][]): Generator<void, CaseIndex, void> {
  let work = 0;
  const nodes = new Map<string, IndexedNode>();
  const edges = new Map<string, GraphEdge>();
  const files = new Map<string, { nodes: string[]; edges: string[] }>();
  const problems: Extraction["problems"] = [];

  for (const [path, out] of extractions) {
    const entry = files.get(path) ?? { nodes: [], edges: [] };
    files.set(path, entry);
    problems.push(...out.problems);
    for (const node of out.nodes) {
      entry.nodes.push(node.id);
      if (++work % STEP === 0) yield;
      const known = nodes.get(node.id);
      if (known) known.sources.push(node.source);
      else nodes.set(node.id, { ...node, sources: [node.source] });
    }
    for (const edge of out.edges) {
      entry.edges.push(edge.id);
      if (++work % STEP === 0) yield;
      if (!edges.has(edge.id)) edges.set(edge.id, edge);
    }
  }

  const resolve = resolver(nodes);
  const endpoint = (id: string, source: SourcePosition) => {
    if (nodes.has(id)) return id;
    const name = id.startsWith(UNRESOLVED) ? id.slice(UNRESOLVED.length) : id;
    const found = id.startsWith(UNRESOLVED) ? resolve(name) : undefined;
    if (found) return found;
    // A link to nothing stays visible as a placeholder (BW-04-15 resolves it when the target appears).
    const placeholder = nodeId.unresolved(name);
    const known = nodes.get(placeholder);
    if (known) known.sources.push(source);
    else
      nodes.set(placeholder, {
        id: placeholder,
        kind: "unresolved",
        label: name,
        target: name,
        source,
        sources: [source],
      });
    return placeholder;
  };

  const graph: CaseGraph = new MultiDirectedGraph<IndexedNode, GraphEdge>();
  const resolved: GraphEdge[] = [];
  for (const edge of edges.values()) {
    if (++work % STEP === 0) yield;
    const from = endpoint(edge.from, edge.source);
    const to = endpoint(edge.to, edge.source);
    // Most edges already point at real nodes; copy only the ones whose ends were resolved.
    resolved.push(
      from === edge.from && to === edge.to ? edge : ({ ...edge, from, to } as GraphEdge),
    );
  }
  const nodesByKind = new Map<NodeKind, Set<string>>();
  const edgesByKind = new Map<EdgeKind, Set<string>>();
  for (const node of nodes.values()) {
    if (++work % STEP === 0) yield;
    graph.addNode(node.id, node);
    const set = nodesByKind.get(node.kind) ?? new Set<string>();
    set.add(node.id);
    nodesByKind.set(node.kind, set);
  }
  for (const edge of resolved) {
    if (++work % STEP === 0) yield;
    graph.addDirectedEdgeWithKey(edge.id, edge.from, edge.to, edge);
    const set = edgesByKind.get(edge.kind) ?? new Set<string>();
    set.add(edge.id);
    edgesByKind.set(edge.kind, set);
  }
  return { graph, nodesByKind, edgesByKind, files, problems };
}

/** Merges extractions, in file order, into an index. */
export function assembleIndex(extractions: [path: string, Extraction][]): CaseIndex {
  const steps = assemble(extractions);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/**
 * Builds the index in one go. In the app it runs in the index worker (index.worker.ts), which keeps
 * the main thread free; the launch desk builds there within the 1.5s budget (08-guardrails).
 */
export function buildIndex(files: Iterable<CaseFile>): CaseIndex {
  const sorted = [...files].sort(fileOrder);
  return assembleIndex(sorted.map((file) => [file.path, extractFile(file.path, file.content)]));
}

interface Platform {
  setTimeout(callback: () => void, ms: number): unknown;
  performance: { now(): number };
  TextDecoder: new () => { decode(bytes: Uint8Array): string };
}
const platform = globalThis as unknown as Platform;
const pause = () => new Promise<void>((resolve) => platform.setTimeout(resolve, 0));

/** Rows per chunk when a big table is read in slices. */
const ROWS_PER_SLICE = 500;

/**
 * The same build, in slices, for threads that must keep answering while it runs, such as a Node
 * process serving the agent harness: it yields to the event loop whenever `sliceMs` of work has
 * run, and reads big transfer tables a few hundred rows at a time. It can't stop the garbage
 * collector pausing that thread, so it is no substitute for the worker on the browser's main
 * thread. Gives exactly the graph `buildIndex` gives.
 */
export async function buildIndexSliced(
  files: Iterable<CaseFile>,
  options: { sliceMs?: number } = {},
): Promise<CaseIndex> {
  const sliceMs = options.sliceMs ?? 8;
  let started = platform.performance.now();
  const breathe = async () => {
    if (platform.performance.now() - started < sliceMs) return;
    await pause();
    started = platform.performance.now();
  };

  const extractions: [string, Extraction][] = [];
  for (const file of [...files].sort(fileOrder)) {
    const newline = file.content.indexOf("\n");
    if (
      /\.csv$/i.test(file.path) &&
      newline !== -1 &&
      isTransferTable(file.content.slice(0, newline + 1))
    ) {
      const header = file.content.slice(0, newline);
      const merged: Extraction = { nodes: [], edges: [], problems: [] };
      const seenNodes = new Set<string>();
      const seenEdges = new Set<string>();
      let start = newline + 1;
      let firstRowLine = 2;
      while (start < file.content.length) {
        let end = start;
        let rows = 0;
        while (rows < ROWS_PER_SLICE && end !== -1 && end < file.content.length) {
          end = file.content.indexOf("\n", end) + 1 || file.content.length;
          rows++;
        }
        const chunk = `${header}\n${file.content.slice(start, end)}`;
        const out = extractTransfers(file.path, chunk, { firstRowLine });
        firstRowLine += rows;
        start = end;
        // One table, many chunks: keep each node and edge once, as one whole-file pass would.
        for (const node of out.nodes) {
          if (seenNodes.has(node.id)) continue;
          seenNodes.add(node.id);
          merged.nodes.push(node);
        }
        for (const edge of out.edges) {
          if (seenEdges.has(edge.id)) continue;
          seenEdges.add(edge.id);
          merged.edges.push(edge);
        }
        merged.problems.push(...out.problems);
        await breathe();
      }
      extractions.push([file.path, merged]);
    } else {
      extractions.push([file.path, extractFile(file.path, file.content)]);
    }
    await breathe();
  }
  const steps = assemble(extractions);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
    await breathe();
  }
}

/** Reads every file of a case through its source, then builds the index in slices. */
export async function buildIndexFromSource(
  source: CaseSource,
  options: { sliceMs?: number } = {},
): Promise<CaseIndex> {
  const decoder = new platform.TextDecoder();
  const files: CaseFile[] = [];
  for (const entry of await source.list()) {
    if (entry.kind === "file")
      files.push({ path: entry.path, content: decoder.decode(await source.read(entry.path)) });
  }
  return buildIndexSliced(files, options);
}
