import { MultiDirectedGraph } from "graphology";
import { isWindowFile } from "../model/window";
import { type Chain, chainKey } from "../schema/chain";
import type { CaseSource } from "../sources/CaseSource";
import { type Extraction, extractFile, extractTransfers, isTransferTable } from "./extract";
import { type Member, type Settled, settleGroup } from "./identity";
import {
  type EdgeKind,
  type GraphEdge,
  type GraphNode,
  isChainEdge,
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

/** The order files are read in: notes first, then everything else, each group by path. */
export function compareFilePaths(a: string, b: string): number {
  const noteA = /\.(md|markdown)$/i.test(a) ? 0 : 1;
  const noteB = /\.(md|markdown)$/i.test(b) ? 0 : 1;
  return noteA - noteB || (a < b ? -1 : a > b ? 1 : 0);
}

/** Notes first, then everything else, each group by path: notes' labels win over tables'. */
const fileOrder = (a: CaseFile, b: CaseFile) => compareFilePaths(a.path, b.path);

/**
 * What a link name points at. Records by id first (`OBS-001`), then notes by path without the
 * extension (`notes/funding`), then notes by file name, case-insensitively as Obsidian does (the
 * shortest path wins a tie), then transactions by signature and wallets by address. An address that
 * several chains use names nothing by itself: `base:0x…` says which one is meant (ADR-046).
 */
function resolver(nodes: Iterable<IndexedNode>): (name: string) => string | undefined {
  const records = new Map<string, string>();
  const paths = new Map<string, string>();
  const stems = new Map<string, { id: string; path: string }>();
  const keys = new Map<string, string>();
  const addresses = new Map<string, { id: string; chain: Chain } | null>();
  for (const node of nodes) {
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
      const known = addresses.get(node.address);
      if (known === undefined) addresses.set(node.address, { id: node.id, chain: node.chain });
      else if (known && known.chain !== node.chain) addresses.set(node.address, null);
      const qualified = qualifiedKey(node);
      if (qualified && !keys.has(qualified)) keys.set(qualified, node.id);
    }
  }
  return (name) => {
    const bare = name.replace(/\.(md|markdown)$/i, "");
    return (
      records.get(name) ??
      paths.get(bare.toLowerCase()) ??
      stems.get(bare.toLowerCase())?.id ??
      keys.get(name) ??
      addresses.get(name)?.id
    );
  };
}

const resolvers = new WeakMap<CaseIndex, (name: string) => string | undefined>();

/** What a name written in the case points at, by the rule its links were read with. */
export function resolveName(index: CaseIndex, name: string): string | undefined {
  let resolve = resolvers.get(index);
  if (!resolve) {
    resolve = resolver(index.graph.mapNodes((_, node) => node));
    resolvers.set(index, resolve);
  }
  return resolve(chainKey(name));
}

/** An EVM address with its chain in front, which one address on several chains needs. */
export const qualifiedKey = ({ chain, address }: { chain: Chain; address: string }) =>
  chain === "solana" ? undefined : `${chain}:${address}`;

export const UNRESOLVED = "unresolved:";

/**
 * A name plain text can't use by accident: it has a digit or a space (`OBS-002`, `Farm B`, `D1`),
 * or it's a chain key. A single ordinary word (`Timeline`) is never a mention.
 */
export const mentionable = (name: string) =>
  name.length >= 2 && (/\d/.test(name) || /\s/.test(name.trim()) || name.length >= 32);

/** Words as mentions compare them: letters and digits, joined by `_`, `.` or `-` inside a word. */
const WORD = /[A-Za-z0-9](?:[A-Za-z0-9_.-]*[A-Za-z0-9])?/g;

/** The words plain text spells a name with, or nothing when it can't (`[x]`, `a/b`). */
export function nameWords(name: string): string[] | undefined {
  const words = name.match(WORD) ?? [];
  if (!words[0] || words.join(" ") !== name.trim().replace(/\s+/g, " ")) return undefined;
  return words.map(chainKey);
}

/** The words of a text, as mentions compare them. */
export const textWords = (text: string): string[] => (text.match(WORD) ?? []).map(chainKey);

/** A name mentions look for, by its words. */
export interface MentionCandidate {
  words: string[];
  target: string;
}

/** Names by their first word, longest first, as `findMentions` reads them. */
export type MentionTable = Map<string, MentionCandidate[]>;

/**
 * Two names spelled with the same words (`Farm B`, `Farm  B`) name one thing or none: when they
 * point at different things, or one of them is ambiguous, neither is matched.
 */
export function mentionTable(names: Map<string, string | null>): MentionTable {
  const byWords = new Map<string, { words: string[]; target: string | null }>();
  for (const [name, target] of names) {
    const words = nameWords(name);
    if (!words) continue;
    const key = words.join(" ");
    const known = byWords.get(key);
    if (!known) byWords.set(key, { words, target });
    else if (known.target !== target) known.target = null;
  }
  const table: MentionTable = new Map();
  for (const { words, target } of byWords.values()) {
    const first = words[0];
    if (!target || !first) continue;
    const list = table.get(first) ?? [];
    list.push({ words, target });
    table.set(first, list);
  }
  for (const list of table.values()) sortCandidates(list);
  return table;
}

/** Longest first; two names of one length and first word differ in a later word, so never tie. */
export const sortCandidates = (list: MentionCandidate[]) =>
  list.sort((a, b) => b.words.length - a.words.length);

/**
 * The mentions in one note's text, as [target, line, column]: the first mention of each target
 * only, and none of the targets in `skip` (the note itself and what it already links to).
 */
export function findMentions(
  text: NonNullable<Extraction["text"]>,
  table: MentionTable,
  skip: Set<string>,
): [target: string, line: number, column: number][] {
  const found: [target: string, line: number, column: number][] = [];
  const seen = new Set(skip);
  for (const span of text) {
    const words = [...span.text.matchAll(WORD)];
    for (let index = 0; index < words.length; index++) {
      const word = words[index];
      const candidates = word && table.get(chainKey(word[0]));
      if (!word || !candidates) continue;
      for (const candidate of candidates) {
        const length = candidate.words.length;
        let fits = index + length <= words.length;
        for (let offset = 1; fits && offset < length; offset++) {
          const before = words[index + offset - 1];
          const next = words[index + offset];
          const gap =
            before && next
              ? span.text.slice((before.index ?? 0) + before[0].length, next.index ?? 0)
              : "";
          fits = !!next && chainKey(next[0]) === candidate.words[offset] && /^\s+$/.test(gap);
        }
        if (!fits) continue;
        if (!seen.has(candidate.target)) {
          seen.add(candidate.target);
          found.push([candidate.target, span.line, span.column + (word.index ?? 0)]);
        }
        index += length - 1;
        break;
      }
    }
  }
  return found;
}

/** The mention edge a note's text makes at a position. */
export function mentionEdge(path: string, target: string, line: number, column: number): GraphEdge {
  const note = nodeId.note(path);
  return {
    id: `mentions:${path}:${line}:${column}:${note}->${target}`,
    kind: "mentions",
    from: note,
    to: target,
    confidence: 1,
    tier: "observed",
    firstSeen: null,
    lastSeen: null,
    source: { file: path, line, column },
  };
}

/**
 * Finds mentions (ADR-031): plain text in a note that names a record by id, a note by its id,
 * label, alias or title, a wallet by address or a transaction by signature. Names compare word by
 * word and exactly, EVM hex in any case; a name two things share, as one address on two chains is,
 * is ambiguous and never matched. Each note mentions
 * each thing once, at its first mention, and not at all when it already links to it.
 */
function mentionsFinder(
  extractions: [path: string, Extraction][],
  nodes: Map<string, IndexedNode>,
  resolve: (name: string) => string | undefined,
) {
  const noteNames = new Map<string, string | null>();
  for (const [path, out] of extractions) {
    for (const name of out.names ?? []) {
      const known = noteNames.get(name);
      noteNames.set(
        name,
        known === undefined || known === nodeId.note(path) ? nodeId.note(path) : null,
      );
    }
  }
  const names = new Map<string, string | null>();
  const add = (name: string, target: string | null | undefined) => {
    if (!target || !mentionable(name) || names.has(name)) return;
    names.set(name, target);
  };
  for (const node of nodes.values()) {
    if (node.kind === "observation" || node.kind === "hypothesis")
      add(node.id.slice(node.kind.length + 1), node.id);
    else if (node.kind === "wallet") {
      if (names.has(node.address)) names.set(node.address, null);
      else add(node.address, node.id);
    } else if (node.kind === "tx") add(node.signature, node.id);
  }
  for (const [name, target] of noteNames) {
    if (names.has(name) || !mentionable(name)) continue;
    // A record's id names the record, as a link does; otherwise the note.
    const linked = resolve(name);
    names.set(name, target === null ? null : (linked ?? target));
  }

  const table = mentionTable(names);
  return (text: NonNullable<Extraction["text"]>, skip: Set<string>) =>
    findMentions(text, table, skip);
}

/** Work items between pauses while assembling. */
const STEP = 1_000;

/** Merges extractions, in file order, into an index, pausing (yield) every few thousand items. */
function* assemble(extractions: [path: string, Extraction][]): Generator<void, CaseIndex, void> {
  let work = 0;
  const nodes = new Map<string, IndexedNode>();
  const edges = new Map<string, GraphEdge>();
  const files = new Map<string, { nodes: string[]; edges: string[] }>();
  const problems: Extraction["problems"] = [];
  /** A wallet note and the wallet it's about. */
  const subjects = new Map<string, string>();

  for (const [path, out] of extractions) {
    const entry = files.get(path) ?? { nodes: [], edges: [] };
    files.set(path, entry);
    problems.push(...out.problems);
    if (out.subject) subjects.set(nodeId.note(path), out.subject);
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

  const resolve = resolver(nodes.values());
  const endpoint = (id: string, source: SourcePosition) => {
    const named = id.startsWith(UNRESOLVED);
    if (!named && nodes.has(id)) return id;
    const name = named ? id.slice(UNRESOLVED.length) : id;
    const found = named ? resolve(name) : undefined;
    if (found) return found;
    // A link to nothing stays visible as a placeholder, with every place that links to it
    // (BW-04-15 resolves it when the target appears).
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
  // Ends first: a link to a wallet note, read from a transaction, stands for its wallet.
  const ends: Member[] = [];
  const groups = new Map<string, Member[]>();
  for (const edge of edges.values()) {
    if (++work % STEP === 0) yield;
    let from = endpoint(edge.from, edge.source);
    let to = endpoint(edge.to, edge.source);
    const end: Member = { id: edge.id, edge: edge as Member["edge"], from, to };
    if (isChainEdge(edge)) {
      from = subjects.get(from) ?? from;
      to = subjects.get(to) ?? to;
      end.from = from;
      end.to = to;
      const group = `${edge.kind}|${edge.tx ?? ""}`;
      const list = groups.get(group);
      if (list) list.push(end);
      else groups.set(group, [end]);
    }
    ends.push(end);
  }
  // One transfer, however many files record it; two identical legs stay two (./identity.ts).
  const settled = new Map<string, Settled>();
  for (const members of groups.values()) {
    if (++work % STEP === 0) yield;
    settleGroup(members, settled);
  }
  const linked = new Map<string, Set<string>>();
  for (const { edge: end, from, to } of ends) {
    const edge = end as GraphEdge;
    const result = isChainEdge(edge) ? settled.get(edge.id) : undefined;
    if (result && !result.kept) continue;
    const targets = linked.get(from) ?? new Set<string>();
    targets.add(to);
    linked.set(from, targets);
    // Most edges already point at real nodes; copy only the ones whose ends were resolved.
    resolved.push(
      result?.fields
        ? ({ ...edge, from, to, ...result.fields } as GraphEdge)
        : from === edge.from && to === edge.to
          ? edge
          : ({ ...edge, from, to } as GraphEdge),
    );
  }

  const mentionsIn = mentionsFinder(extractions, nodes, resolve);
  for (const [path, out] of extractions) {
    if (!out.text?.length) continue;
    if (++work % STEP === 0) yield;
    const note = nodeId.note(path);
    const skip = new Set(linked.get(note));
    skip.add(note);
    if (out.subject) skip.add(out.subject);
    for (const [target, line, column] of mentionsIn(out.text, skip)) {
      const edge = mentionEdge(path, target, line, column);
      files.get(path)?.edges.push(edge.id);
      resolved.push(edge);
    }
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
    if (entry.kind === "file" && !isWindowFile(entry.path))
      files.push({ path: entry.path, content: decoder.decode(await source.read(entry.path)) });
  }
  return buildIndexSliced(files, options);
}
