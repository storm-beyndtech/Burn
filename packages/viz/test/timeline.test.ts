import { AgentRun, buildIndex, type CaseFile, createIncrementalIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { beforeAll, describe, expect, it } from "vitest";
import {
  countBetween,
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

describe("a transfer the case gives only the day of", () => {
  const [from, to, tx] = [
    "6fc6XBh5fpoFXDAwvMPakBt8w9U13L7VxrSce2uFpi39",
    "2b5NhFxybtLo5w4mPEqbx5CsfrA861cBYumvWnJ2uCoo",
    "5".repeat(87),
  ];
  const events = (time: string) =>
    projectTimeline(
      buildIndex([
        {
          path: "transfers.csv",
          content: `signature,block_time,source,target,lamports\n${tx},${time},${from},${to},5`,
        },
        {
          path: "observations/OBS-001.md",
          content: `---\ntype: observation\nid: OBS-001\nstatus: verified\n---\nSeen in [[${tx}]].\n`,
        },
      ]),
    ).current.events;

  const placed = (time: string) =>
    events(time)
      .map(({ kind, time: at, day }) => [kind, at, day])
      .sort();

  it("sits at the day's start in UTC, says so, and so does the observation it places", () => {
    const start = Date.UTC(2026, 8, 13);
    const day = [start - 3_600_000, start + 86_400_000 - 1];
    expect(placed("2026-09-13")).toEqual([
      ["observation", start, day],
      ["transfer", start, day],
    ]);
    // The day's first moment written as a time is that moment.
    const moment = "2026-09-13T00:00:00+01:00";
    expect(placed(moment)).toEqual([
      ["observation", Date.parse(moment), undefined],
      ["transfer", Date.parse(moment), undefined],
    ]);
  });

  it("is the same day in a column that says WAT", () => {
    const content = `source,target,kind,sol,date_wat\n${from},${to},transfer,1,2026-09-13`;
    const [event] = projectTimeline(buildIndex([{ path: "edges.csv", content }])).current.events;
    const start = Date.UTC(2026, 8, 13);
    expect(event).toMatchObject({ time: start, day: [start - 3_600_000, start + 82_800_000 - 1] });
  });

  it("is marked as reported when it names no transaction", () => {
    const row = (signature: string) =>
      `signature,source,target,sol,date_time\n${signature},${from},${to},1,2026-09-13`;
    const marked = (signature: string) =>
      projectTimeline(
        buildIndex([{ path: "edges.csv", content: row(signature) }]),
      ).current.events.map(({ reported }) => reported);
    expect(marked("")).toEqual([true]);
    expect(marked(tx)).toEqual([undefined]);
  });

  it("counts in any window its day touches", () => {
    const within = (from: string, to: string) =>
      countBetween(events("2026-09-13"), Date.parse(from), Date.parse(to));
    expect(within("2026-09-13T15:00:00Z", "2026-09-13T16:00:00Z")).toBe(2);
    expect(within("2026-09-12T23:00:00Z", "2026-09-12T23:30:00Z")).toBe(2);
    expect(within("2026-09-12T20:00:00Z", "2026-09-12T22:59:59Z")).toBe(0);
    expect(within("2026-09-14T00:00:00Z", "2026-09-14T01:00:00Z")).toBe(0);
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

  it("ties a call to the finding it proposed once a person accepts it", () => {
    const call = runs.find(({ producedIds }) => producedIds.length > 0) as AgentRun;
    const [id = ""] = call.producedIds;
    const nodesIn = (extra: CaseFile[]) =>
      projectTimeline(buildIndex(extra), [call]).current.events.at(-1)?.nodes;
    expect(nodesIn([])).toEqual([]);
    const claim = `---\ntype: finding\nid: ${id}\n---\n\n> [!claim derived 0.6] Shared.\n> ^finding\n`;
    expect(nodesIn([{ path: `findings/${id}.md`, content: claim }])).toEqual([
      `claim:findings/${id}.md#^finding`,
    ]);
    const hypothesis = `---\ntype: hypothesis\nid: ${id}\nstatus: open\n---\n`;
    expect(nodesIn([{ path: `findings/${id}.md`, content: hypothesis }])).toEqual([
      `hypothesis:${id}`,
    ]);
  });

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
    // Shorten the ledger, restore it, shorten it again: each change merges in place.
    for (const content of [shorter, ledger.content, shorter]) {
      const change = live.apply([{ type: "changed", path: ledger.path, content }]);
      timeline.changed(change);
    }
    expect(calls).toBe(3);
    const fresh = projectTimeline(
      buildIndex(files.map((file) => (file === ledger ? { ...file, content: shorter } : file))),
      runs,
    );
    expect(timeline.current.events).toEqual(fresh.current.events);
    expect(timeline.current.undated).toEqual(fresh.current.undated);
  }, 60_000);
});
