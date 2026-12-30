import { MultiDirectedGraph } from "graphology";
import { isWindowFile } from "../model/window";
import { forgetPatterns } from "../patterns/detect";
import type { CaseChange, CaseSource } from "../sources/CaseSource";
import { type Extraction, extractFile } from "./extract";
import { type Member, type Settled, settleGroup, type TransferFields } from "./identity";
import {
  type CaseFile,
  type CaseGraph,
  type CaseIndex,
  compareFilePaths,
  findMentions,
  type IndexedNode,
  type MentionCandidate,
  mentionable,
  mentionEdge,
  nameWords,
  qualifiedKey,
  sortCandidates,
  textWords,
  UNRESOLVED,
} from "./index";
import {
  CHAIN_EDGE_KINDS,
  type ChainEdge,
  type ChainEdgeKind,
  type EdgeKind,
  type GraphEdge,
  type GraphNode,
  isChainEdge,
  type NodeKind,
  nodeId,
} from "./types";

/**
 * The incremental indexer (BW-04-13, 02-architecture): it keeps a case's index in step with
 * `CaseSource.watch()` by re-extracting only the files that changed and patching the graph in
 * place. It holds, for every rule the full build applies across files (names resolving to records
 * and notes, placeholders for links to nothing, a transfer read from two files kept once, a wallet
 * note standing for its wallet, mentions), the reverse lookups that say which nodes and edges a
 * change can reach, and recomputes only those. The result is the graph `buildIndex` gives for the
 * same files: the property test in `test/incremental.test.ts` checks it over random edits.
 */

/** A file's new state, with its text when it exists. */
export type FileChange =
  | { type: "added" | "changed"; path: string; content: string }
  | { type: "removed"; path: string };

/** What one batch changed in the index, by id: what live queries re-check (BW-04-14). */
export interface IndexChange {
  files: string[];
  nodes: { added: string[]; changed: string[]; removed: string[] };
  edges: { added: string[]; changed: string[]; removed: string[] };
}

export interface IncrementalIndex {
  /** The live index. `apply` changes it in place and keeps the same object. */
  readonly index: CaseIndex;
  /** Applies one batch of file changes and says what changed in the index. */
  apply(changes: FileChange[]): IndexChange;
}

interface Occurrence<T> {
  path: string;
  index: number;
  item: T;
}

/** What the index made of one edge as extracted, before the graph's own dedupe. */
interface EdgeState {
  raw: GraphEdge;
  path: string;
  index: number;
  /** Its ends with names resolved, before a wallet note stands in for its wallet. */
  from: string;
  to: string;
  kept: boolean;
  /** What the index adds to a kept transfer (./identity.ts). */
  fields?: TransferFields | undefined;
  /** The edge last built for the graph, and the raw edge and fields it was built from. */
  built?: { edge: GraphEdge; raw: GraphEdge; fields: TransferFields | undefined } | undefined;
}

/** A transaction's edge as settling reads it, with the state it updates. */
interface GroupMember extends Member {
  state: EdgeState;
}

/** The names a node answers to in links and in plain text. */
interface NodeKeys {
  record?: string | undefined;
  path?: string | undefined;
  stem?: string | undefined;
  chainKey?: string | undefined;
  /** An EVM address with its chain in front. */
  qualified?: string | undefined;
  mention?: string | undefined;
}

const NOTE_PREFIX = "note:";
const lowerBare = (name: string) => name.replace(/\.(md|markdown)$/i, "").toLowerCase();

/** A set kept as a bare value while it holds one: most transfers are read from one file. */
type Members = string | string[];
const addMember = (map: Map<string, Members>, key: string, id: string) => {
  const known = map.get(key);
  if (known === undefined) map.set(key, id);
  else if (typeof known === "string") {
    if (known !== id) map.set(key, [known, id]);
  } else if (!known.includes(id)) known.push(id);
};
const removeMember = (map: Map<string, Members>, key: string, id: string) => {
  const known = map.get(key);
  if (known === id) map.delete(key);
  else if (Array.isArray(known)) {
    const kept = known.filter((other) => other !== id);
    map.set(key, kept.length === 1 ? (kept[0] as string) : kept);
  }
};
const membersOf = (known: Members | undefined): string[] =>
  known === undefined ? [] : typeof known === "string" ? [known] : known;

const addTo = <K, V>(map: Map<K, Set<V>>, key: K, value: V) => {
  const set = map.get(key);
  if (set) set.add(value);
  else map.set(key, new Set([value]));
};
const removeFrom = <K, V>(map: Map<K, Set<V>>, key: K, value: V) => {
  const set = map.get(key);
  if (!set) return;
  set.delete(value);
  if (set.size === 0) map.delete(key);
};

function keysOf(node: GraphNode | undefined): NodeKeys {
  if (!node) return {};
  if (node.kind === "observation" || node.kind === "hypothesis") {
    const record = node.id.slice(node.kind.length + 1);
    return { record, mention: mentionable(record) ? record : undefined };
  }
  if (node.kind === "note") {
    const bare = lowerBare(node.path);
    return { path: bare, stem: bare.replace(/^.*\//, "") };
  }
  if (node.kind === "tx")
    return {
      chainKey: node.signature,
      mention: mentionable(node.signature) ? node.signature : undefined,
    };
  if (node.kind === "wallet")
    return {
      chainKey: node.address,
      qualified: qualifiedKey(node),
      mention: mentionable(node.address) ? node.address : undefined,
    };
  if (node.kind === "token" || node.kind === "program")
    return { chainKey: node.address, qualified: qualifiedKey(node) };
  return {};
}

/**
 * Whether two nodes or edges hold the same data: plain values compared field by field, as JSON
 * would see them (a key whose value is undefined counts as absent), without writing either out.
 */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false;
    return true;
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  let count = 0;
  for (const key in left) {
    if (left[key] === undefined) continue;
    count++;
    if (!same(left[key], right[key])) return false;
  }
  for (const key in right) if (right[key] !== undefined) count--;
  return count === 0;
}
/**
 * Field by field: settling runs for every edge of every changed transaction. The sightings go
 * first: a transfer that changed has most often gained or lost one, and they're cheaper to compare
 * than the long transfer key.
 */
function sameFields(a: TransferFields | undefined, b: TransferFields | undefined) {
  if (a === b) return true;
  if (a === undefined || b === undefined || a.identity !== b.identity) return false;
  if (a.sightings.length !== b.sightings.length) return false;
  for (let i = 0; i < a.sightings.length; i++) {
    const one = a.sightings[i] as TransferFields["sightings"][number];
    const other = b.sightings[i] as TransferFields["sightings"][number];
    if (
      one.line !== other.line ||
      one.column !== other.column ||
      one.match !== other.match ||
      one.file !== other.file
    )
      return false;
  }
  return a.transfer === b.transfer;
}

class Engine {
  readonly index: CaseIndex = {
    graph: new MultiDirectedGraph<IndexedNode, GraphEdge>() as CaseGraph,
    nodesByKind: new Map<NodeKind, Set<string>>(),
    edgesByKind: new Map<EdgeKind, Set<string>>(),
    files: new Map(),
    problems: [],
  };

  // Files, in the order the full build reads them.
  private order: string[] = [];
  private rank = new Map<string, number>();
  private readonly extractions = new Map<string, Extraction>();

  // Nodes as extracted, and the names links resolve through.
  private readonly nodeOcc = new Map<string, Occurrence<GraphNode>[]>();
  private readonly nodeKeys = new Map<string, NodeKeys>();
  private readonly records = new Map<string, Set<string>>();
  private readonly notePaths = new Map<string, Set<string>>();
  private readonly stems = new Map<string, Set<string>>();
  private readonly chainKeys = new Map<string, Set<string>>();
  /** Every name something looks up (a link's name, a note's name), by its lowercased bare form. */
  private readonly lookups = new Map<string, Set<string>>();

  // Edges as extracted, and what the graph made of them.
  private readonly edgeOcc = new Map<string, Occurrence<GraphEdge>[]>();
  private readonly edges = new Map<string, EdgeState>();
  /** Edges by the end they were extracted with. */
  private readonly refs = new Map<string, Set<string>>();
  /** Placeholders by the edges that end at them: 1 from, 2 to, 3 both. */
  private readonly placeholders = new Map<string, Map<string, number>>();
  /** Edges read from transactions that end at a note, which a wallet note's subject can redirect. */
  private readonly noteEnds = new Map<string, Set<string>>();
  /**
   * Edges read from transactions, by kind and transaction: the part of the key that names never
   * change, so a copy always shares it. Its signature string is the edge's own.
   */
  private readonly groups = new Map<ChainEdgeKind, Map<string, Members>>(
    CHAIN_EDGE_KINDS.map((kind) => [kind, new Map<string, Members>()]),
  );
  private groupOf(kind: ChainEdgeKind) {
    return this.groups.get(kind) as Map<string, Members>;
  }
  private readonly subjects = new Map<string, string>();
  private readonly linked = new Map<string, Map<string, number>>();

  // Mentions.
  private readonly nodeNames = new Map<string, Set<string>>();
  private readonly noteNames = new Map<string, Set<string>>();
  private readonly names = new Map<string, string | null>();
  private readonly spellings = new Map<string, Set<string>>();
  private readonly spellingTargets = new Map<string, string>();
  private readonly firstWords = new Map<string, Set<string>>();
  private readonly table = new Map<string, MentionCandidate[]>();
  private readonly wordNotes = new Map<string, Set<string>>();
  private readonly mentions = new Map<string, GraphEdge[]>();

  apply(changes: FileChange[]): IndexChange {
    const batch = new Map<string, FileChange>();
    for (const change of changes) batch.set(change.path, change);
    const dirty = new Dirty();
    const fresh = new Map<string, Extraction | undefined>();
    for (const [path, change] of batch) {
      if (change.type === "removed" && !this.extractions.has(path)) continue;
      fresh.set(path, change.type === "removed" ? undefined : extractFile(path, change.content));
    }

    // File order first: every position compared below reads it.
    let reordered = false;
    for (const [path, extraction] of fresh) {
      const known = this.extractions.has(path);
      if (known === (extraction !== undefined)) continue;
      reordered = true;
      if (extraction) this.order.push(path);
      else this.order = this.order.filter((other) => other !== path);
    }
    if (reordered) {
      this.order.sort(compareFilePaths);
      this.rank = new Map(this.order.map((path, index) => [path, index]));
    }

    for (const [path, extraction] of fresh) {
      const old = this.extractions.get(path);
      if (old) this.unindexFile(path, old, dirty);
      if (extraction) {
        this.extractions.set(path, extraction);
        this.indexFile(path, extraction, dirty);
      } else this.extractions.delete(path);
      dirty.files.add(path);
    }

    this.updateNodes(dirty);
    this.updateLookups(dirty);
    this.updateSubjects(dirty);
    this.updateEdges(dirty);
    this.updateGroups(dirty);
    this.updateNames(dirty);
    const change = this.patch(dirty, fresh);
    // The index is the same object with other transfers in it, so what was read off them is old.
    forgetPatterns(this.index);
    return change;
  }

  // ---------------------------------------------------------------------------------------------
  // Positions: file order, then order within the file.

  private before(a: { path: string; index: number }, b: { path: string; index: number }) {
    return (this.rank.get(a.path) ?? 0) - (this.rank.get(b.path) ?? 0) || a.index - b.index;
  }

  private insert<T>(map: Map<string, Occurrence<T>[]>, id: string, occurrence: Occurrence<T>) {
    const list = map.get(id);
    if (!list) {
      map.set(id, [occurrence]);
      return;
    }
    list.push(occurrence);
    list.sort((a, b) => this.before(a, b));
  }

  private drop<T>(map: Map<string, Occurrence<T>[]>, id: string, path: string) {
    const list = map.get(id);
    if (!list) return;
    const kept = list.filter((occurrence) => occurrence.path !== path);
    if (kept.length) map.set(id, kept);
    else map.delete(id);
  }

  private position(id: string) {
    const first = this.nodeOcc.get(id)?.[0];
    return first ?? { path: "", index: 0 };
  }

  // ---------------------------------------------------------------------------------------------
  // Files in and out.

  private indexFile(path: string, extraction: Extraction, dirty: Dirty) {
    extraction.nodes.forEach((node, index) => {
      this.insert(this.nodeOcc, node.id, { path, index, item: node });
      dirty.nodes.add(node.id);
    });
    extraction.edges.forEach((edge, index) => {
      this.insert(this.edgeOcc, edge.id, { path, index, item: edge });
      dirty.edges.add(edge.id);
    });
    const note = nodeId.note(path);
    if (!dirty.subjectsBefore.has(note)) dirty.subjectsBefore.set(note, this.subjects.get(note));
    if (extraction.subject) this.subjects.set(note, extraction.subject);
    dirty.subjects.add(note);
    for (const name of extraction.names ?? []) {
      if (!this.noteNames.has(name)) this.addLookup(name);
      addTo(this.noteNames, name, note);
      dirty.names.add(name);
    }
    for (const span of extraction.text ?? [])
      for (const word of textWords(span.text)) addTo(this.wordNotes, word, path);
    dirty.mentions.add(path);
  }

  private unindexFile(path: string, extraction: Extraction, dirty: Dirty) {
    for (const node of extraction.nodes) {
      this.drop(this.nodeOcc, node.id, path);
      dirty.nodes.add(node.id);
    }
    for (const edge of extraction.edges) {
      this.drop(this.edgeOcc, edge.id, path);
      dirty.edges.add(edge.id);
    }
    const note = nodeId.note(path);
    if (!dirty.subjectsBefore.has(note)) dirty.subjectsBefore.set(note, this.subjects.get(note));
    this.subjects.delete(note);
    dirty.subjects.add(note);
    for (const name of extraction.names ?? []) {
      removeFrom(this.noteNames, name, note);
      if (!this.noteNames.has(name)) this.removeLookup(name);
      dirty.names.add(name);
    }
    for (const span of extraction.text ?? [])
      for (const word of textWords(span.text)) removeFrom(this.wordNotes, word, path);
    dirty.mentions.add(path);
  }

  /** A name something looks up; the same name may be used by a link and a note at once. */
  private addLookup(name: string) {
    addTo(this.lookups, lowerBare(name), name);
  }

  private removeLookup(name: string) {
    if (this.noteNames.has(name) || this.refs.has(UNRESOLVED + name)) return;
    removeFrom(this.lookups, lowerBare(name), name);
  }

  // ---------------------------------------------------------------------------------------------
  // Nodes and the names they answer to.

  private nodeValue(id: string): IndexedNode | undefined {
    const list = this.nodeOcc.get(id);
    const first = list?.[0];
    if (!list || !first) return undefined;
    return { ...first.item, sources: list.map((occurrence) => occurrence.item.source) };
  }

  private updateNodes(dirty: Dirty) {
    for (const id of dirty.nodes) {
      const value = this.nodeValue(id);
      dirty.values.set(id, value);
      const before = this.nodeKeys.get(id) ?? {};
      const after = keysOf(value);
      // A node's position moves with its first occurrence: every table it's in re-picks.
      this.rekey(this.records, before.record, after.record, id, dirty.exact);
      this.rekey(this.chainKeys, before.chainKey, after.chainKey, id, dirty.exact);
      this.rekey(this.chainKeys, before.qualified, after.qualified, id, dirty.exact);
      this.rekey(this.notePaths, before.path, after.path, id, dirty.lower);
      this.rekey(this.stems, before.stem, after.stem, id, dirty.lower);
      this.rekey(this.nodeNames, before.mention, after.mention, id, dirty.names);
      if (value) this.nodeKeys.set(id, after);
      else this.nodeKeys.delete(id);
      const existed = this.index.graph.hasNode(id);
      if (existed !== (value !== undefined))
        for (const edge of this.refs.get(id) ?? []) dirty.edges.add(edge);
    }
  }

  private rekey(
    table: Map<string, Set<string>>,
    before: string | undefined,
    after: string | undefined,
    id: string,
    changed: Set<string>,
  ) {
    if (before === after) {
      // It stays in the table under the same key; only its position may have moved.
      if (after !== undefined) changed.add(after);
      return;
    }
    if (before !== undefined) {
      removeFrom(table, before, id);
      changed.add(before);
    }
    if (after !== undefined) {
      addTo(table, after, id);
      changed.add(after);
    }
  }

  private first(ids: Set<string> | undefined) {
    let best: string | undefined;
    for (const id of ids ?? [])
      if (best === undefined || this.before(this.position(id), this.position(best)) < 0) best = id;
    return best;
  }

  private last(ids: Set<string> | undefined) {
    let best: string | undefined;
    for (const id of ids ?? [])
      if (best === undefined || this.before(this.position(id), this.position(best)) > 0) best = id;
    return best;
  }

  /** As the full build's resolver: records, note paths, note names, then chain keys. */
  private resolve(name: string): string | undefined {
    const bare = lowerBare(name);
    return (
      this.first(this.records.get(name)) ??
      this.last(this.notePaths.get(bare)) ??
      this.shortestNote(this.stems.get(bare)) ??
      this.chainKey(name)
    );
  }

  private shortestNote(ids: Set<string> | undefined) {
    let best: string | undefined;
    for (const id of ids ?? []) {
      const path = id.slice(NOTE_PREFIX.length);
      const known = best?.slice(NOTE_PREFIX.length);
      if (
        known === undefined ||
        path.length < known.length ||
        (path.length === known.length && path < known)
      )
        best = id;
    }
    return best;
  }

  /**
   * A signature names its last transaction; an address names its first wallet, token or program, or
   * nothing when several chains use it.
   */
  private chainKey(name: string) {
    const ids = this.chainKeys.get(name);
    if (!ids) return undefined;
    const txs = new Set([...ids].filter((id) => this.nodeOcc.get(id)?.[0]?.item.kind === "tx"));
    if (txs.size) return this.last(txs);
    return this.onOneChain(ids) ? this.first(ids) : undefined;
  }

  private onOneChain(ids: Set<string>) {
    const chains = new Set<string>();
    for (const id of ids) {
      const node = this.nodeOcc.get(id)?.[0]?.item;
      if (node && "chain" in node) chains.add(node.chain);
    }
    return chains.size <= 1;
  }

  /** Links and note names whose resolution may have moved. */
  private updateLookups(dirty: Dirty) {
    const affected = new Set<string>();
    for (const key of dirty.exact) {
      if (this.noteNames.has(key) || this.refs.has(UNRESOLVED + key)) affected.add(key);
    }
    for (const key of dirty.lower)
      for (const name of this.lookups.get(key) ?? []) affected.add(name);
    for (const name of affected) {
      for (const edge of this.refs.get(UNRESOLVED + name) ?? []) dirty.edges.add(edge);
      if (this.noteNames.has(name)) dirty.names.add(name);
    }
  }

  private updateSubjects(dirty: Dirty) {
    for (const note of dirty.subjects) {
      if (dirty.subjectsBefore.get(note) === this.subjects.get(note)) continue;
      for (const edge of this.noteEnds.get(note) ?? []) dirty.edges.add(edge);
      dirty.mentions.add(note.slice(NOTE_PREFIX.length));
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Edges.

  /** As the full build's endpoint: a node that exists, a name that resolves, or a placeholder. */
  private endpoint(id: string): string {
    const named = id.startsWith(UNRESOLVED);
    if (!named && this.nodeOcc.has(id)) return id;
    const name = named ? id.slice(UNRESOLVED.length) : id;
    return (named ? this.resolve(name) : undefined) ?? nodeId.unresolved(name);
  }

  private updateEdges(dirty: Dirty) {
    for (const id of dirty.edges) {
      const before = this.edges.get(id);
      if (before) this.forget(id, before, dirty);
      const first = this.edgeOcc.get(id)?.[0];
      if (!first) {
        this.edges.delete(id);
        // An edge that wasn't kept (another file's copy of a transfer) isn't in the graph to drop.
        if (before?.kept) dirty.final.add(id);
        continue;
      }
      const raw = first.item;
      const state: EdgeState = {
        raw,
        path: first.path,
        index: first.index,
        from: this.endpoint(raw.from),
        to: this.endpoint(raw.to),
        kept: true,
      };
      this.edges.set(id, state);
      this.remember(id, state, dirty);
      dirty.final.add(id);
    }
  }

  private remember(id: string, state: EdgeState, dirty: Dirty) {
    this.refer(state.raw.from, id, state.path);
    this.refer(state.raw.to, id, state.path);
    this.mark(state.from, id, 1, dirty);
    this.mark(state.to, id, 2, dirty);
    const edge = state.raw;
    if (isChainEdge(edge)) {
      if (state.from.startsWith(NOTE_PREFIX)) addTo(this.noteEnds, state.from, id);
      if (state.to.startsWith(NOTE_PREFIX)) addTo(this.noteEnds, state.to, id);
      addMember(this.groupOf(edge.kind), edge.tx ?? "", id);
      dirty.group(edge.kind, edge.tx ?? "");
    }
  }

  /** Records the end an edge was extracted with, so a change to what it names finds the edge. */
  private refer(end: string, id: string, path: string) {
    if (end.startsWith(UNRESOLVED)) {
      if (!this.refs.has(end)) this.addLookup(end.slice(UNRESOLVED.length));
    } else if (this.nodeOcc.get(end)?.some((occurrence) => occurrence.path === path)) {
      // A node the edge's own file makes can't vanish while the edge stands (most table rows).
      return;
    }
    addTo(this.refs, end, id);
  }

  private unrefer(end: string, id: string) {
    removeFrom(this.refs, end, id);
    if (end.startsWith(UNRESOLVED) && !this.refs.has(end))
      this.removeLookup(end.slice(UNRESOLVED.length));
  }

  private unmark(end: string, id: string, dirty: Dirty) {
    const list = this.placeholders.get(end);
    if (!list) return;
    list.delete(id);
    if (list.size === 0) this.placeholders.delete(end);
    dirty.placeholders.add(end);
  }

  private forget(id: string, state: EdgeState, dirty: Dirty) {
    this.unrefer(state.raw.from, id);
    this.unrefer(state.raw.to, id);
    this.unmark(state.from, id, dirty);
    this.unmark(state.to, id, dirty);
    const edge = state.raw;
    if (isChainEdge(edge)) {
      if (state.from.startsWith(NOTE_PREFIX)) removeFrom(this.noteEnds, state.from, id);
      if (state.to.startsWith(NOTE_PREFIX)) removeFrom(this.noteEnds, state.to, id);
      removeMember(this.groupOf(edge.kind), edge.tx ?? "", id);
      dirty.group(edge.kind, edge.tx ?? "");
    }
  }

  private mark(end: string, id: string, bit: number, dirty: Dirty) {
    if (!end.startsWith(UNRESOLVED)) return;
    const list = this.placeholders.get(end) ?? new Map<string, number>();
    list.set(id, (list.get(id) ?? 0) | bit);
    this.placeholders.set(end, list);
    dirty.placeholders.add(end);
  }

  private ends(state: EdgeState) {
    if (!isChainEdge(state.raw)) return { from: state.from, to: state.to };
    return { from: this.standIn(state.from), to: this.standIn(state.to) };
  }

  /** The wallet a wallet note stands for, when an end is such a note (only notes have subjects). */
  private standIn(end: string) {
    return end.startsWith(NOTE_PREFIX) ? (this.subjects.get(end) ?? end) : end;
  }

  /**
   * Which of a transaction's edges the graph keeps, and what each kept transfer adds: settled by
   * ./identity.ts, as the full build settles them.
   */
  private updateGroups(dirty: Dirty) {
    const settled = new Map<string, Settled>();
    const byPosition = (a: GroupMember, b: GroupMember) => this.before(a.state, b.state);
    for (const [kind, txs] of dirty.groups) {
      const group = this.groupOf(kind);
      for (const tx of txs) {
        const members: GroupMember[] = [];
        for (const id of membersOf(group.get(tx))) {
          const state = this.edges.get(id);
          if (!state) continue;
          members.push({
            id,
            edge: state.raw as ChainEdge,
            from: this.standIn(state.from),
            to: this.standIn(state.to),
            state,
          });
        }
        if (members.length > 1) members.sort(byPosition);
        settled.clear();
        settleGroup(members, settled);
        for (const { id, state } of members) {
          const result = settled.get(id);
          const kept = result?.kept ?? true;
          const fields = result?.fields;
          const unchanged = sameFields(fields, state.fields);
          if (kept !== state.kept || !unchanged) dirty.final.add(id);
          state.kept = kept;
          // Unchanged fields keep their object, so the edge built from them can be reused.
          if (!unchanged) state.fields = fields;
        }
      }
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Mention names.

  /** As the full build: a node's name first, then a note's name if one note has it. */
  private nameTarget(name: string): string | null | undefined {
    const nodes = this.nodeNames.get(name);
    if (nodes && !this.onOneChain(nodes)) return null;
    const node = this.first(nodes);
    if (node) return node;
    const owners = this.noteNames.get(name);
    if (!owners || !mentionable(name)) return undefined;
    if (owners.size > 1) return null;
    const [owner] = owners;
    return this.resolve(name) ?? owner ?? null;
  }

  private updateNames(dirty: Dirty) {
    const spellings = new Set<string>();
    for (const name of dirty.names) {
      const target = this.nameTarget(name);
      const before = this.names.get(name);
      if (target === before && this.names.has(name) === (target !== undefined)) continue;
      const words = nameWords(name);
      const spelling = words?.join(" ");
      if (target === undefined) this.names.delete(name);
      else this.names.set(name, target);
      if (spelling === undefined) continue;
      if (target === undefined) removeFrom(this.spellings, spelling, name);
      else addTo(this.spellings, spelling, name);
      spellings.add(spelling);
    }
    const words = new Set<string>();
    for (const spelling of spellings) {
      let target: string | null | undefined;
      for (const name of this.spellings.get(spelling) ?? []) {
        const next = this.names.get(name) ?? null;
        target = target === undefined || target === next ? next : null;
      }
      const before = this.spellingTargets.get(spelling);
      if ((target ?? undefined) === before) continue;
      const first = spelling.split(" ")[0] ?? "";
      if (target) {
        this.spellingTargets.set(spelling, target);
        addTo(this.firstWords, first, spelling);
      } else {
        this.spellingTargets.delete(spelling);
        removeFrom(this.firstWords, first, spelling);
      }
      words.add(first);
    }
    for (const word of words) {
      const list: MentionCandidate[] = [];
      for (const spelling of this.firstWords.get(word) ?? []) {
        const target = this.spellingTargets.get(spelling);
        if (target) list.push({ words: spelling.split(" "), target });
      }
      if (list.length) this.table.set(word, sortCandidates(list));
      else this.table.delete(word);
      for (const path of this.wordNotes.get(word) ?? []) dirty.mentions.add(path);
    }
  }

  // ---------------------------------------------------------------------------------------------
  // The graph.

  /**
   * The graph's edge for a kept state. The last one built is reused while its raw edge, ends and
   * fields are the same objects, so an unchanged edge compares equal to the graph's at once.
   */
  private build(state: EdgeState, from: string, to: string): GraphEdge {
    const { fields, raw, built } = state;
    if (
      built &&
      built.raw === raw &&
      built.fields === fields &&
      built.edge.from === from &&
      built.edge.to === to
    )
      return built.edge;
    const edge = fields
      ? ({ ...raw, from, to, ...fields } as GraphEdge)
      : from === raw.from && to === raw.to
        ? raw
        : ({ ...raw, from, to } as GraphEdge);
    state.built = { edge, raw, fields };
    return edge;
  }

  private patch(dirty: Dirty, fresh: Map<string, Extraction | undefined>): IndexChange {
    const { graph } = this.index;
    const change = new ChangeLog();

    // Edges that go or change leave first, so nodes can follow.
    const adds: GraphEdge[] = [];
    for (const id of dirty.final) {
      const state = this.edges.get(id);
      let wanted: GraphEdge | undefined;
      // Settling found new fields for an edge built before: it differs, no need to compare.
      let differs = false;
      if (state?.kept) {
        const { from, to } = this.ends(state);
        differs = state.built !== undefined && state.built.fields !== state.fields;
        wanted = this.build(state, from, to);
      }
      const current = graph.hasEdge(id) ? graph.getEdgeAttributes(id) : undefined;
      if (current && wanted && !differs && same(current, wanted)) continue;
      if (
        current &&
        wanted &&
        current.kind === wanted.kind &&
        current.from === wanted.from &&
        current.to === wanted.to
      ) {
        // Same kind and ends (a transfer's sightings, mostly): no index it sits in moves.
        graph.replaceEdgeAttributes(id, wanted);
        change.edge(id, "changed");
        continue;
      }
      if (current) this.removeEdge(id, current, dirty, change);
      if (wanted) adds.push(wanted);
    }

    // Placeholders: every place that links to them, in the order the full build reads edges.
    for (const id of dirty.placeholders) {
      const list = this.placeholders.get(id);
      if (!list?.size) {
        dirty.values.set(id, undefined);
        continue;
      }
      const sources = [...list]
        .map(([edge, bits]) => [this.edges.get(edge), bits] as const)
        .filter((entry): entry is readonly [EdgeState, number] => entry[0] !== undefined)
        .sort((a, b) => this.before(a[0], b[0]))
        .flatMap(([state, bits]) =>
          [bits & 1, bits & 2].filter(Boolean).map(() => state.raw.source),
        );
      const name = id.slice(UNRESOLVED.length);
      const first = sources[0];
      if (!first) continue;
      dirty.values.set(id, {
        id,
        kind: "unresolved",
        label: name,
        target: name,
        source: first,
        sources,
      });
    }

    const gone: string[] = [];
    for (const [id, value] of dirty.values) {
      if (!value) {
        if (graph.hasNode(id)) gone.push(id);
        continue;
      }
      if (graph.hasNode(id)) {
        if (same(graph.getNodeAttributes(id), value)) continue;
        graph.replaceNodeAttributes(id, value);
        change.node(id, "changed");
      } else {
        graph.addNode(id, value);
        addTo(this.index.nodesByKind, value.kind, id);
        change.node(id, "added");
      }
    }
    for (const id of gone) {
      // Mentions of a node that goes are found again below; nothing else may still point at it.
      for (const edge of graph.edges(id)) {
        const attributes = graph.getEdgeAttributes(edge);
        if (attributes.kind !== "mentions")
          throw new Error(`incremental index: ${edge} still ends at ${id}`);
        this.removeEdge(edge, attributes, dirty, change);
        dirty.mentions.add(attributes.source.file);
      }
      const kind = graph.getNodeAttribute(id, "kind");
      graph.dropNode(id);
      removeFrom(this.index.nodesByKind, kind, id);
      change.node(id, "removed");
    }

    for (const edge of adds) this.addEdge(edge, dirty, change);
    this.updateMentions(dirty, change);

    for (const path of dirty.files) {
      const extraction = this.extractions.get(path);
      if (!extraction) {
        this.index.files.delete(path);
        continue;
      }
      this.index.files.set(path, {
        nodes: extraction.nodes.map((node) => node.id),
        edges: [
          ...extraction.edges.map((edge) => edge.id),
          ...(this.mentions.get(path) ?? []).map((edge) => edge.id),
        ],
      });
    }
    this.index.problems = this.order.flatMap((path) => this.extractions.get(path)?.problems ?? []);
    return change.result([...fresh.keys()]);
  }

  private addEdge(edge: GraphEdge, dirty: Dirty, change: ChangeLog) {
    this.index.graph.addDirectedEdgeWithKey(edge.id, edge.from, edge.to, edge);
    addTo(this.index.edgesByKind, edge.kind, edge.id);
    change.edge(edge.id, "added");
    if (edge.kind === "mentions") return;
    const targets = this.linked.get(edge.from) ?? new Map<string, number>();
    const count = targets.get(edge.to) ?? 0;
    targets.set(edge.to, count + 1);
    this.linked.set(edge.from, targets);
    if (count === 0 && edge.from.startsWith(NOTE_PREFIX))
      dirty.mentions.add(edge.from.slice(NOTE_PREFIX.length));
  }

  private removeEdge(id: string, edge: GraphEdge, dirty: Dirty, change: ChangeLog) {
    this.index.graph.dropEdge(id);
    removeFrom(this.index.edgesByKind, edge.kind, id);
    change.edge(id, "removed");
    if (edge.kind === "mentions") return;
    const targets = this.linked.get(edge.from);
    const count = targets?.get(edge.to) ?? 0;
    if (!targets || count === 0) return;
    if (count > 1) targets.set(edge.to, count - 1);
    else {
      targets.delete(edge.to);
      if (targets.size === 0) this.linked.delete(edge.from);
      if (edge.from.startsWith(NOTE_PREFIX))
        dirty.mentions.add(edge.from.slice(NOTE_PREFIX.length));
    }
  }

  private updateMentions(dirty: Dirty, change: ChangeLog) {
    const { graph } = this.index;
    for (const path of dirty.mentions) {
      for (const edge of this.mentions.get(path) ?? []) {
        if (graph.hasEdge(edge.id)) this.removeEdge(edge.id, edge, dirty, change);
      }
      this.mentions.delete(path);
      dirty.files.add(path);
      const extraction = this.extractions.get(path);
      if (!extraction?.text?.length) continue;
      const note = nodeId.note(path);
      const skip = new Set(this.linked.get(note)?.keys());
      skip.add(note);
      if (extraction.subject) skip.add(extraction.subject);
      const edges = findMentions(extraction.text, this.table, skip).map(([target, line, column]) =>
        mentionEdge(path, target, line, column),
      );
      for (const edge of edges) this.addEdge(edge, dirty, change);
      if (edges.length) this.mentions.set(path, edges);
    }
  }
}

/** What a batch touched, as it flows through the layers. */
class Dirty {
  readonly files = new Set<string>();
  readonly nodes = new Set<string>();
  /** Nodes' new values (undefined: gone), extracted and placeholders. */
  readonly values = new Map<string, IndexedNode | undefined>();
  /** Names looked up exactly (records, chain keys) and by lowercased bare path (notes). */
  readonly exact = new Set<string>();
  readonly lower = new Set<string>();
  readonly subjects = new Set<string>();
  readonly subjectsBefore = new Map<string, string | undefined>();
  readonly edges = new Set<string>();
  readonly placeholders = new Set<string>();
  /** Transactions whose transfers re-pick which copy the graph keeps, by edge kind. */
  readonly groups = new Map<ChainEdgeKind, Set<string>>();
  group(kind: ChainEdgeKind, tx: string) {
    const set = this.groups.get(kind) ?? new Set<string>();
    set.add(tx);
    this.groups.set(kind, set);
  }
  readonly final = new Set<string>();
  readonly names = new Set<string>();
  readonly mentions = new Set<string>();
}

class ChangeLog {
  private readonly nodes = new Map<string, "added" | "changed" | "removed">();
  private readonly edges = new Map<string, "added" | "changed" | "removed">();

  node(id: string, what: "added" | "changed" | "removed") {
    this.nodes.set(id, merge(this.nodes.get(id), what));
  }

  edge(id: string, what: "added" | "changed" | "removed") {
    this.edges.set(id, merge(this.edges.get(id), what));
  }

  result(files: string[]): IndexChange {
    return { files, nodes: group(this.nodes), edges: group(this.edges) };
  }
}

/** Removed then added in one batch is a change; added then removed is nothing. */
function merge(
  before: "added" | "changed" | "removed" | "none" | undefined,
  what: "added" | "changed" | "removed",
): "added" | "changed" | "removed" {
  if (before === undefined) return what;
  if (before === "removed" && what === "added") return "changed";
  if (before === "added" && what === "removed") return "removed";
  if (before === "added") return "added";
  return what;
}

function group(map: Map<string, "added" | "changed" | "removed">) {
  const out = { added: [] as string[], changed: [] as string[], removed: [] as string[] };
  for (const [id, what] of map) out[what].push(id);
  return out;
}

/** An incremental index of `files`, built by the same rules as `buildIndex`. */
export function createIncrementalIndex(files: Iterable<CaseFile>): IncrementalIndex {
  const engine = new Engine();
  engine.apply(
    [...files].map((file) => ({ type: "added", path: file.path, content: file.content })),
  );
  return engine;
}

interface Platform {
  TextDecoder: new () => { decode(bytes: Uint8Array): string };
}
const platform = globalThis as unknown as Platform;

/**
 * Reads a batch of `watch()` changes through the source and applies them. A file that is gone by
 * the time it's read counts as removed.
 */
export async function applyCaseChanges(
  incremental: IncrementalIndex,
  source: CaseSource,
  changes: CaseChange[],
): Promise<IndexChange> {
  const decoder = new platform.TextDecoder();
  const batch: FileChange[] = [];
  for (const change of changes) {
    if (isWindowFile(change.path)) continue;
    if (change.type === "removed") {
      batch.push({ type: "removed", path: change.path });
      continue;
    }
    try {
      const content = decoder.decode(await source.read(change.path));
      batch.push({ type: change.type, path: change.path, content });
    } catch (error) {
      if ((error as { code?: string }).code !== "not-found") throw error;
      batch.push({ type: "removed", path: change.path });
    }
  }
  return incremental.apply(batch);
}

/**
 * Keeps an index in step with a source: each `watch()` batch is read and applied in the order it
 * came, one at a time. Returns the function that stops following.
 */
export function followSource(
  incremental: IncrementalIndex,
  source: CaseSource,
  listener: { onChange?(change: IndexChange): void; onError?(error: unknown): void } = {},
): () => void {
  let queue = Promise.resolve();
  let stopped = false;
  const unwatch = source.watch((changes) => {
    queue = queue.then(async () => {
      if (stopped) return;
      try {
        const change = await applyCaseChanges(incremental, source, changes);
        if (!stopped) listener.onChange?.(change);
      } catch (error) {
        listener.onError?.(error);
      }
    });
  });
  return () => {
    stopped = true;
    unwatch();
  };
}
