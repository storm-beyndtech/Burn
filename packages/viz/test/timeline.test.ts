import { AgentRun, buildIndex, type CaseFile, createIncrementalIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { beforeAll, describe, expect, it } from "vitest";
import {
  eventsBetween,
  firstAtOrAfter,
  pastLastAtOrBefore,
  projectTimeline,
  type TimelineEvent,
  timelineRange,
} from "../src/projections/timeline";

const at = (id: string, time: number): TimelineEvent => ({ id, kind: "transfer", time, nodes: [] });

describe("searching by time", () => {
  const events = [at("a", 10), at("b", 20), at("c", 20), at("d", 20), at("e", 30)];

  it("finds the first event at or after a time, and the end of those at or before it", () => {
    expect(firstAtOrAfter(events, 20)).toBe(1);
    expect(pastLastAtOrBefore(events, 20)).toBe(4);
    expect(firstAtOrAfter(events, 21)).toBe(4);
    expect(firstAtOrAfter(events, 0)).toBe(0);
    expect(firstAtOrAfter(events, 31)).toBe(5);
    expect(pastLastAtOrBefore(events, 9)).toBe(0);
    expect(firstAtOrAfter([], 5)).toBe(0);
  });

  it("returns a window with both ends included", () => {
    const timeline = { events, undated: [] };
    expect(eventsBetween(timeline, 20, 30).map((event) => event.id)).toEqual(["b", "c", "d", "e"]);
    expect(eventsBetween(timeline, 11, 19)).toEqual([]);
    expect(timelineRange(timeline)).toEqual([10, 30]);
    expect(timelineRange({ events: [], undated: [] })).toBeNull();
  });
});

describe("the timeline of the launch-desk fixture", () => {
  let files: CaseFile[];
  let runs: AgentRun[];
  beforeAll(async () => {
    files = await generateLaunchDesk(1);
    const jsonl = files.find((file) => file.path === "agent-runs.jsonl")?.content ?? "";
    runs = jsonl
      .trim()
      .split("\n")
      .map((line) => AgentRun.parse(JSON.parse(line)));
  }, 60_000);

  it("holds every dated transfer, placed observations and agent runs, in time order", () => {
    const index = buildIndex(files);
    const { current } = projectTimeline(index, runs);
    const dated = [...(index.edgesByKind.get("funds") ?? [])].filter(
      (id) => index.graph.getEdgeAttribute(id, "firstSeen") !== null,
    );
    const byKind = (kind: string) => current.events.filter((event) => event.kind === kind);
    expect(byKind("transfer")).toHaveLength(dated.length);
    expect(byKind("agent-run")).toHaveLength(runs.length);
    const observations = index.nodesByKind.get("observation")?.size ?? 0;
    expect(byKind("observation").length + current.undated.length).toBe(observations);
    expect(byKind("observation").length).toBeGreaterThan(0);
    for (let i = 1; i < current.events.length; i++) {
      const [a, b] = [current.events[i - 1], current.events[i]] as [TimelineEvent, TimelineEvent];
      expect(a.time < b.time || (a.time === b.time && a.id < b.id)).toBe(true);
    }
    // Every node an event names is in the index.
    for (const event of current.events.slice(0, 2000)) {
      for (const node of event.nodes) expect(index.graph.hasNode(node), node).toBe(true);
    }
  }, 60_000);

  it("places an observation at the earliest transfer of the transactions it links to", () => {
    const index = buildIndex(files);
    const { current } = projectTimeline(index);
    const observation = current.events.find((event) => event.kind === "observation");
    if (!observation) throw new Error("no placed observation");
    const [, ...txs] = observation.nodes;
    expect(txs.length).toBeGreaterThan(0);
    const times = current.events
      .filter((event) => event.kind === "transfer" && txs.includes(event.nodes[2] ?? ""))
      .map((event) => event.time);
    expect(observation.time).toBe(Math.min(...times));
  }, 60_000);

  it("finds any window by binary search, as a scan would", () => {
    const { current } = projectTimeline(buildIndex(files));
    const range = timelineRange(current);
    if (!range) throw new Error("empty timeline");
    const [first, last] = range;
    for (let step = 0; step < 20; step++) {
      const from = first + ((last - first) * step) / 20;
      const to = from + (last - first) / 37;
      const scanned = current.events.filter((event) => event.time >= from && event.time <= to);
      expect(eventsBetween(current, from, to)).toEqual(scanned);
    }
  }, 60_000);

  it("follows an index change in place, matching a fresh timeline", () => {
    const live = createIncrementalIndex(files);
    const timeline = projectTimeline(live.index, runs);
    let calls = 0;
    timeline.subscribe(() => calls++);
    const ledger = files.find((file) => file.path === "data/derived/transfers.csv");
    if (!ledger) throw new Error("no ledger");
    const lines = ledger.content.trim().split("\n");
    const shorter = [lines[0], ...lines.slice(1, -250)].join("\n");
    // The budget is the fastest of three runs (shorten, restore, shorten), so one busy moment on
    // a shared machine doesn't decide it.
    const runs_: number[] = [];
    for (const content of [shorter, ledger.content, shorter]) {
      const change = live.apply([{ type: "changed", path: ledger.path, content }]);
      const started = performance.now();
      timeline.changed(change);
      runs_.push(performance.now() - started);
    }
    expect(Math.min(...runs_)).toBeLessThan(50);
    expect(calls).toBe(3);
    const fresh = projectTimeline(
      buildIndex(files.map((file) => (file === ledger ? { ...file, content: shorter } : file))),
      runs,
    );
    expect(timeline.current.events).toEqual(fresh.current.events);
    expect(timeline.current.undated).toEqual(fresh.current.undated);
  }, 60_000);
});
