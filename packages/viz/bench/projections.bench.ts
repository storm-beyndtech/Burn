/**
 * BW-06-16: the viz projections' speed, where the views wait on them. On the whole launch desk
 * (seed 1, some 24,500 nodes and 122,000 edges): the operation and timeline projections built from
 * the index and following one changed note, the global graph, the local graph two rings out from
 * the desk wallet, which 08-guardrails gives 100ms to open, and the case map's layout (BW-06-27),
 * which has 200ms.
 *
 *   pnpm --filter @burn/viz bench
 *
 * Each result is written to test-results/bench/<name>.json. With BENCH_BASELINE naming a folder of
 * results from another run (CI's perf workflow runs the base branch first), each benchmark is
 * compared with its baseline and fails when its median is more than 10% slower, the gate the index
 * benchmarks use (packages/case-model/bench). See README.md.
 */
import {
  AgentRun,
  buildIndex,
  type CaseFile,
  type CaseIndex,
  createIncrementalIndex,
  createQueryApi,
} from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { type BaselineData, type Bench, beforeAll, describe, expect, test } from "vitest";
import { projectGlobal, projectLocal } from "../src/projections/graph";
import { projectOperation } from "../src/projections/operation";
import { projectTimeline } from "../src/projections/timeline";
import { type FundsLink, layoutCase } from "../src/views/OperationMap/columns";
import { jobsOf } from "../src/views/OperationMap/jobs";

/** The most a run may slow down before it fails: the median, against the baseline's. */
const TOLERANCE = 1.1;
const RESULTS = "test-results/bench";
/** 08-guardrails: GraphView local depth 2 opens in under 100ms. */
const LOCAL_OPEN_MS = 100;
/** BW-06-27: the case map's jobs and columns, on the main thread. */
const CASE_LAYOUT_MS = 200;

interface Platform {
  process: {
    env: Record<string, string | undefined>;
    getBuiltinModule(id: "node:fs"): {
      existsSync(path: string): boolean;
      readFileSync(path: string, encoding: "utf8"): string;
    };
  };
}
const { process } = globalThis as unknown as Platform;
const fs = process.getBuiltinModule("node:fs");
const baselineFolder = process.env.BENCH_BASELINE;

/** The baseline's result for one benchmark, or nothing when there is none to compare with. */
function baseline(name: string): BaselineData | undefined {
  if (!baselineFolder) return undefined;
  const file = `${baselineFolder}/${name}.json`;
  return fs.existsSync(file)
    ? (JSON.parse(fs.readFileSync(file, "utf8")) as BaselineData)
    : undefined;
}

/** Slow work (whole projections) runs a fixed number of times; quick work runs for a second. */
const SLOW = { iterations: 8, time: 0, warmupIterations: 2, warmupTime: 0 };
const QUICK = { iterations: 64, time: 1_000 };
/** A benchmark over the limit is measured again, up to this many times, before it fails. */
const ATTEMPTS = 3;

/**
 * Runs one benchmark, writes its result, and holds it to the baseline when there is one, as the
 * index benchmarks do. A failure is soft: the benchmarks after it still run and write their numbers.
 */
async function measure(
  bench: Bench,
  name: string,
  fn: () => void,
  options: { slow?: boolean; afterEach?: () => void } = {},
): Promise<number> {
  const { slow, ...hooks } = options;
  const run = slow ? SLOW : QUICK;
  const head = () => bench(name, { writeResult: `${RESULTS}/${name}.json`, ...hooks }, fn);
  const base = baseline(name);
  if (!base) {
    const result = await head().run(run);
    return result.latency.p50;
  }
  const limit = base.latency.p50 * TOLERANCE;
  let median = Number.POSITIVE_INFINITY;
  for (let attempt = 0; attempt < ATTEMPTS && median > limit; attempt++) {
    const results = await bench.compare(
      bench.from(`${name} (base)`, () => base),
      head(),
      run,
    );
    median = Math.min(median, results.get(name).latency.p50);
  }
  expect
    .soft(median, `${name}: median ${median.toFixed(3)}ms against ${base.latency.p50.toFixed(3)}ms`)
    .toBeLessThanOrEqual(limit);
  return median;
}

/** The node with the most edges: the desk wallet, which pays every other wallet's fees. */
function hubOf(index: CaseIndex): string {
  const { graph } = index;
  return graph.reduceNodes(
    (best, id) => (best === "" || graph.degree(id) > graph.degree(best) ? id : best),
    "",
  );
}

describe("launch-desk", () => {
  let files: CaseFile[];
  let index: CaseIndex;
  let runs: AgentRun[];
  beforeAll(async () => {
    files = await generateLaunchDesk(1);
    index = buildIndex(files);
    const log = files.find((file) => file.path === "agent-runs.jsonl")?.content ?? "";
    runs = log
      .split("\n")
      .filter((line) => line.trim() !== "")
      .map((line) => AgentRun.parse(JSON.parse(line)));
  }, 120_000);

  test("operation projection", async ({ bench }) => {
    expect(projectOperation(index).current.flows.size).toBeGreaterThan(10_000);
    await measure(bench, "launch-desk-operation-build", () => void projectOperation(index), {
      slow: true,
    });
  }, 600_000);

  test("timeline projection", async ({ bench }) => {
    expect(projectTimeline(index, runs).current.events.length).toBeGreaterThan(10_000);
    await measure(bench, "launch-desk-timeline-build", () => void projectTimeline(index, runs), {
      slow: true,
    });
  }, 600_000);

  test("one changed note, followed by both projections", async ({ bench }) => {
    const incremental = createIncrementalIndex(files);
    const operation = projectOperation(incremental.index);
    const timeline = projectTimeline(incremental.index, runs);
    // The middle transaction note: a line added, then taken away again after each run.
    const notes = files
      .filter((file) => /(?:^|\/)transactions\/[^/]+\.md$/.test(file.path))
      .sort((a, b) => (a.path < b.path ? -1 : 1));
    const note = notes[Math.floor(notes.length / 2)];
    expect(note).toBeDefined();
    const { path, content } = note as CaseFile;
    const edited = `${content}\nSeen again in the second export.\n`;
    const follow = (next: string) => {
      const change = incremental.apply([{ type: "changed", path, content: next }]);
      operation.changed(change);
      timeline.changed(change);
    };
    await measure(bench, "launch-desk-projections-change-note", () => follow(edited), {
      afterEach: () => follow(content),
    });
  }, 600_000);

  test("graph projections", async ({ bench }) => {
    const api = createQueryApi(index);
    const hub = hubOf(index);
    expect(projectLocal(api, index, [hub], 2).edges.length).toBeGreaterThan(0);
    await measure(bench, "launch-desk-global-graph", () => void projectGlobal(index), {
      slow: true,
    });
    const local = await measure(
      bench,
      "launch-desk-local-depth2",
      () => void projectLocal(api, index, [hub], 2),
    );
    expect.soft(local, `local depth 2: ${local.toFixed(1)}ms`).toBeLessThan(LOCAL_OPEN_MS);
  }, 600_000);

  test("case map layout", async ({ bench }) => {
    const { entities, flows } = projectOperation(index).current;
    const ids = [...entities.values()].filter(({ kind }) => kind === "wallet").map(({ id }) => id);
    // One link a pair of wallets, dated by its first flow, as the map gives them.
    const pairs = new Map<string, FundsLink>();
    for (const { from, to, time } of flows.values()) {
      const key = `${from}>${to}`;
      const seen = pairs.get(key);
      const first = seen?.first == null || (time !== null && time < seen.first) ? time : seen.first;
      pairs.set(key, { from, to, first });
    }
    const links = [...pairs.values()];
    expect(links.length).toBeGreaterThan(10_000);
    const layout = await measure(
      bench,
      "launch-desk-case-layout",
      () => void layoutCase(ids, links, jobsOf(ids, links)),
      { slow: true },
    );
    expect.soft(layout, `case layout: ${layout.toFixed(1)}ms`).toBeLessThan(CASE_LAYOUT_MS);
  }, 600_000);
});
