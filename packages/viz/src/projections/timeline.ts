import {
  type AgentRun,
  type CaseIndex,
  findingNodes,
  type IndexChange,
  isReported,
  nodeId,
} from "@burn/case-model";
import { createWhen, DAY, type When } from "./when";

/**
 * BW-06-04: the event timeline (09-visualization). Transfers, observations and agent runs in
 * time order, each with the knowledge-graph node ids it involves, for TimelineView, the replay
 * and the waterfall. Searching by time is a binary search.
 *
 * - A transfer is a funds edge, at the time it was first seen. One the case gives only the day of
 *   sits at that day's start, and says so.
 * - An observation has no time of its own in the index, so it sits at the earliest transfer of
 *   the transactions its note links to or its claims cite; one with none is undated, listed
 *   apart, never guessed.
 * - A statement is what someone said in public (ADR-046), at the time its note gives. It is never an
 *   observation: nobody read it from a chain. One with no time is undated.
 * - An agent run isn't in the index: it comes from `agent-runs.jsonl` (ADR-021), at its start,
 *   with the notes it wrote as its nodes.
 */

export type TimelineEventKind = "transfer" | "observation" | "statement" | "agent-run";

export interface TimelineEvent {
  /** The funds edge's id, the observation's or the statement's node id, or `run:` and the run's id. */
  id: string;
  kind: TimelineEventKind;
  /** Milliseconds since the epoch. */
  time: number;
  /** When an agent run ended; other events are instants. */
  end?: number;
  /** The first and last moment it can have been, when the case gives only the day (ADR-031). */
  day?: When["day"];
  /** A transfer that names no transaction (ADR-031). */
  reported?: true;
  /** A transfer the case says is dust: bait, not money (ADR-046). */
  dust?: true;
  /** The node ids it involves: a transfer's wallets and transaction, an observation itself and the transactions it is placed by, a run's notes. */
  nodes: readonly string[];
}

export interface Timeline {
  /** Sorted by time, then id, so equal times keep one order. */
  events: readonly TimelineEvent[];
  /** Observations with no dated transaction to place them by, and statements with no time. */
  undated: readonly string[];
}

export interface LiveTimeline {
  readonly current: Timeline;
  changed(change: IndexChange): void;
  /** Replaces the agent runs (a new `agent-runs.jsonl`). */
  setRuns(runs: readonly AgentRun[]): void;
  subscribe(listener: (timeline: Timeline) => void): () => void;
}

const compare = (a: TimelineEvent, b: TimelineEvent) =>
  a.time - b.time || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** The index of the first event at or after `time` (events.length when there is none). */
export function firstAtOrAfter(events: readonly TimelineEvent[], time: number): number {
  let low = 0;
  let high = events.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((events[middle] as TimelineEvent).time < time) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** The index just past the last event at or before `time`. */
export function pastLastAtOrBefore(events: readonly TimelineEvent[], time: number): number {
  let low = 0;
  let high = events.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((events[middle] as TimelineEvent).time <= time) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** The events from `from` to `to`, both included. */
export function eventsBetween(timeline: Timeline, from: number, to: number): TimelineEvent[] {
  const { events } = timeline;
  return events.slice(firstAtOrAfter(events, from), pastLastAtOrBefore(events, to));
}

/** How many events can have been from `from` to `to`: one known only by its day, if the day touches it. */
export function countBetween(events: readonly TimelineEvent[], from: number, to: number): number {
  let count = 0;
  const end = pastLastAtOrBefore(events, to + DAY);
  for (let at = firstAtOrAfter(events, from - DAY); at < end; at++) {
    const { time, day } = events[at] as TimelineEvent;
    const [first, last] = day ?? [time, time];
    if (first <= to && last >= from) count++;
  }
  return count;
}

/** The first and last event times, or null for an empty timeline. */
export function timelineRange(timeline: Timeline): [number, number] | null {
  const { events } = timeline;
  const first = events[0];
  const last = events[events.length - 1];
  return first && last ? [first.time, last.time] : null;
}

const sameEvent = (a: TimelineEvent, b: TimelineEvent) =>
  a.time === b.time &&
  a.dust === b.dust &&
  a.day?.[0] === b.day?.[0] &&
  a.nodes.length === b.nodes.length &&
  a.nodes.every((node, i) => node === b.nodes[i]);

const timeOf = (seen: string | null) => {
  if (seen === null) return null;
  const time = Date.parse(seen);
  return Number.isNaN(time) ? null : time;
};

export function projectTimeline(index: CaseIndex, runs: readonly AgentRun[] = []): LiveTimeline {
  const { graph } = index;
  const transfers = new Map<string, TimelineEvent>();
  const observations = new Map<string, TimelineEvent>();
  const statements = new Map<string, TimelineEvent>();
  const undated = new Set<string>();
  let runsNow = runs;
  let runEvents: TimelineEvent[] = [];
  /** Each transaction's dated transfers, for placing observations. */
  const transfersByTx = new Map<string, Set<string>>();
  const whenAt = createWhen();
  const listeners = new Set<(timeline: Timeline) => void>();
  const current = { events: [] as TimelineEvent[], undated: [] as string[] };

  function readTransfer(id: string): string | null {
    if (!graph.hasEdge(id)) return null;
    const edge = graph.getEdgeAttributes(id);
    if (edge.kind !== "funds") return null;
    const when = whenAt(edge);
    const tx = edge.tx === null ? null : nodeId.tx(edge.amount.chain, edge.tx);
    if (when === null) return tx;
    // One shape for the many: a spread per transfer cost the whole timeline a seventh of its time.
    const nodes = tx ? [edge.from, edge.to, tx] : [edge.from, edge.to];
    const event: TimelineEvent = { id, kind: "transfer", time: when.time, nodes };
    if (when.day) event.day = when.day;
    if (isReported(edge)) event.reported = true;
    if (edge.dust) event.dust = true;
    transfers.set(id, event);
    if (tx) {
      const set = transfersByTx.get(tx) ?? new Set<string>();
      transfersByTx.set(tx, set);
      set.add(id);
    }
    return tx;
  }

  function dropTransfer(id: string): string | null {
    const event = transfers.get(id);
    if (!event) return null;
    transfers.delete(id);
    const tx = event.nodes[2] ?? null;
    if (tx) {
      const set = transfersByTx.get(tx);
      set?.delete(id);
      if (set?.size === 0) transfersByTx.delete(tx);
    }
    return tx;
  }

  /** The transaction's earliest dated transfer. */
  const firstTransfer = (tx: string) => {
    let first: TimelineEvent | null = null;
    for (const id of transfersByTx.get(tx) ?? []) {
      const event = transfers.get(id);
      if (event && (first === null || event.time < first.time)) first = event;
    }
    return first;
  };

  /** The note each observation is written in, to re-place it when that file changes. */
  const observationFiles = new Map<string, string>();

  /** The transactions an observation's note links to and its claims cite. */
  function observationTxs(file: string): Set<string> {
    const txs = new Set<string>();
    const note = nodeId.note(file);
    if (!graph.hasNode(note)) return txs;
    for (const linked of graph.outNeighbors(note)) {
      if (linked.startsWith("tx:")) txs.add(linked);
      else if (linked.startsWith("claim:")) {
        for (const cited of graph.outNeighbors(linked)) if (cited.startsWith("tx:")) txs.add(cited);
      }
    }
    return txs;
  }

  /** Places one observation by the earliest dated transaction its note names. */
  function placeObservation(id: string) {
    observations.delete(id);
    undated.delete(id);
    observationFiles.delete(id);
    if (!graph.hasNode(id)) return;
    const node = graph.getNodeAttributes(id);
    if (node.kind !== "observation") return;
    observationFiles.set(id, node.source.file);
    let first: TimelineEvent | null = null;
    const by: string[] = [];
    for (const tx of observationTxs(node.source.file)) {
      const at = firstTransfer(tx);
      if (at === null) continue;
      by.push(tx);
      if (first === null || at.time < first.time) first = at;
    }
    if (first === null) undated.add(id);
    else {
      const { time, day } = first;
      const nodes = [id, ...by.sort()];
      observations.set(id, { id, kind: "observation", time, ...(day && { day }), nodes });
    }
  }

  /** Places one statement at the time its note gives. */
  function placeStatement(id: string) {
    statements.delete(id);
    undated.delete(id);
    if (!graph.hasNode(id)) return;
    const node = graph.getNodeAttributes(id);
    if (node.kind !== "note" || !node.statement) return;
    const time = timeOf(node.statement.time);
    if (time === null) undated.add(id);
    else statements.set(id, { id, kind: "statement", time, nodes: [id] });
  }

  function runEventsFor(list: readonly AgentRun[]) {
    return list.flatMap((run): TimelineEvent[] => {
      const time = timeOf(run.start);
      if (time === null) return [];
      const end = timeOf(run.end) ?? time;
      const nodes = run.producedIds
        .flatMap((id) => findingNodes(id))
        .filter((id) => graph.hasNode(id));
      return [{ id: `run:${run.id}`, kind: "agent-run", time, end, nodes }];
    });
  }

  graph.forEachEdge((id) => {
    readTransfer(id);
  });
  for (const id of index.nodesByKind.get("observation") ?? []) placeObservation(id);
  for (const id of index.nodesByKind.get("note") ?? []) placeStatement(id);
  runEvents = runEventsFor(runs);
  current.events = [
    ...transfers.values(),
    ...observations.values(),
    ...statements.values(),
    ...runEvents,
  ].sort(compare);
  current.undated = [...undated].sort();

  /** Merges the events of `dirty` ids back into the sorted list, without sorting it all again. */
  function publish(dirty: ReadonlySet<string>) {
    const runsById = new Map(runEvents.map((run) => [run.id, run]));
    const kept = current.events.filter((event) => !dirty.has(event.id));
    const fresh: TimelineEvent[] = [];
    for (const id of dirty) {
      const event =
        transfers.get(id) ?? observations.get(id) ?? statements.get(id) ?? runsById.get(id);
      if (event) fresh.push(event);
    }
    fresh.sort(compare);
    const merged: TimelineEvent[] = new Array(kept.length + fresh.length);
    let i = 0;
    let j = 0;
    for (let k = 0; k < merged.length; k++) {
      const a = kept[i];
      const b = fresh[j];
      if (b === undefined || (a !== undefined && compare(a, b) <= 0)) {
        merged[k] = a as TimelineEvent;
        i++;
      } else {
        merged[k] = b;
        j++;
      }
    }
    current.events = merged;
    current.undated = [...undated].sort();
    for (const listener of [...listeners]) listener(current);
  }

  return {
    current,
    changed(change) {
      const dirty = new Set<string>();
      const txs = new Set<string>();
      for (const id of [...change.edges.added, ...change.edges.changed, ...change.edges.removed]) {
        const was = transfers.get(id);
        const before = dropTransfer(id);
        const after = readTransfer(id);
        const now = transfers.get(id);
        if (was && now && sameEvent(was, now)) {
          // Re-read but unchanged: keep the old event, so the sorted list needn't move.
          transfers.set(id, was);
          continue;
        }
        dirty.add(id);
        if (before) txs.add(before);
        if (after) txs.add(after);
      }
      // An observation moves when its note changes, when a transaction it is placed by changes,
      // or, while undated, whenever the case changes.
      const files = new Set(change.files);
      const replace = new Set([...undated].filter((id) => id.startsWith("observation:")));
      for (const id of [...change.nodes.added, ...change.nodes.changed, ...change.nodes.removed]) {
        if (id.startsWith("observation:")) replace.add(id);
        if (id.startsWith("note:")) {
          const was = statements.has(id) || undated.has(id);
          placeStatement(id);
          if (was || statements.has(id) || undated.has(id)) dirty.add(id);
        }
      }
      for (const [id, file] of observationFiles) if (files.has(file)) replace.add(id);
      for (const [id, event] of observations) {
        if (event.nodes.some((node) => txs.has(node))) replace.add(id);
      }
      for (const id of replace) {
        dirty.add(id);
        placeObservation(id);
      }
      // Notes a run wrote may have appeared or gone.
      const notes = (ids: string[]) => ids.some((id) => id.startsWith("note:"));
      if (notes(change.nodes.added) || notes(change.nodes.removed)) {
        for (const run of runEvents) dirty.add(run.id);
        runEvents = runEventsFor(runsNow);
        for (const run of runEvents) dirty.add(run.id);
      }
      publish(dirty);
    },
    setRuns(next) {
      const dirty = new Set(runEvents.map((run) => run.id));
      runsNow = next;
      runEvents = runEventsFor(next);
      for (const run of runEvents) dirty.add(run.id);
      publish(dirty);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
