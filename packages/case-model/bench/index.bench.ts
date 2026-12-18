/**
 * BW-04-16: the index's speed, measured where users wait on it. A full build, one changed note,
 * a removed source file with a live view open, and the queries a view asks: from the hub capped
 * at what a view draws, from an ordinary wallet, and the desk wallet's whole depth-2 neighbourhood
 * uncapped, so a display cap can't hide slow analysis.
 *
 * Two cases, both from the fixtures generator, so nothing here is invented: the launch desk
 * (seed 1, some 24,500 nodes and 122,000 edges), and the launch desk at seeds 1 and 2 side by
 * side, each in its own folder: some 49,000 nodes and 244,000 edges, the synthetic 50k-node case
 * 08-guardrails budgets.
 *
 *   pnpm --filter @burn/case-model bench
 *
 * Each result is written to test-results/bench/<name>.json. With BENCH_BASELINE naming a folder of
 * results from another run (CI's perf workflow runs the base branch first), each benchmark is
 * compared with its baseline and fails when its median is more than 10% slower. See README.md.
 */
import { type BaselineData, type Bench, beforeAll, describe, expect, test } from "vitest";
import { generateLaunchDesk } from "../../fixtures/scripts/generate";
import {
  buildIndex,
  type CaseFile,
  type CaseIndex,
  createIncrementalIndex,
  createQueryApi,
  type EdgeFilter,
  type Reach,
} from "../src/index";

/** The most a run may slow down before it fails: the median, against the baseline's. */
const TOLERANCE = 1.1;
const RESULTS = "test-results/bench";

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

/** Slow work (builds) runs a fixed number of times; quick work runs for a second. */
const SLOW = { iterations: 8, time: 0, warmupIterations: 2, warmupTime: 0 };
const QUICK = { iterations: 64, time: 1_000 };

/**
 * How many times a benchmark over the limit is measured before it fails. Two runs of the same
 * code on one machine differ by up to a fifth on the millisecond queries; a real regression is
 * slow every time, and noise is not.
 */
const ATTEMPTS = 3;

/**
 * Runs one benchmark, writes its result, and holds it to the baseline when there is one. The
 * name is the result's file name, so it stays the same from run to run. A failure is soft: the
 * benchmarks after it still run and write their numbers.
 */
async function measure(
  bench: Bench,
  name: string,
  fn: () => void,
  options: { slow?: boolean; beforeEach?: () => void; afterEach?: () => void } = {},
): Promise<void> {
  const { slow, ...hooks } = options;
  const run = slow ? SLOW : QUICK;
  const head = () => bench(name, { writeResult: `${RESULTS}/${name}.json`, ...hooks }, fn);
  const base = baseline(name);
  if (!base) {
    await head().run(run);
    return;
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
}

/** What a view asks around the hub: depth 2, the chain and the notes' links, capped. */
const VIEW: Reach & EdgeFilter = {
  depth: 2,
  limit: 2_000,
  kinds: ["funds", "pays-fee-for", "signs", "cosigns", "wikilink", "mentions"],
  tiers: ["observed"],
};

/** The node with the most edges: the desk wallet, which pays every other wallet's fees. */
function hubOf(index: CaseIndex): string {
  const { graph } = index;
  return graph.reduceNodes(
    (best, id) => (best === "" || graph.degree(id) > graph.degree(best) ? id : best),
    "",
  );
}

/** The wallet in the middle by edge count: an ordinary one, the same every run. */
function ordinaryWallet(index: CaseIndex): string {
  const { graph } = index;
  const wallets = [...(index.nodesByKind.get("wallet") ?? [])].sort(
    (a, b) => graph.degree(a) - graph.degree(b) || (a < b ? -1 : a > b ? 1 : 0),
  );
  return wallets[Math.floor(wallets.length / 2)] ?? "";
}

/** One case's benchmarks, named `<case>-<what>`. */
function benchmarks(label: string, load: () => Promise<CaseFile[]>, nodes: number): void {
  describe(label, () => {
    let files: CaseFile[];
    let index: CaseIndex;
    let hub: string;
    beforeAll(async () => {
      files = await load();
      index = buildIndex(files);
      hub = hubOf(index);
    }, 120_000);

    test("full build", async ({ bench }) => {
      expect(index.graph.order).toBeGreaterThanOrEqual(nodes);
      expect(index.problems).toEqual([]);
      await measure(bench, `${label}-build`, () => void buildIndex(files), { slow: true });
    }, 600_000);

    test("one changed note", async ({ bench }) => {
      const incremental = createIncrementalIndex(files);
      // The middle wallet note: a line added, then taken away again after each run.
      const notes = files
        .filter((file) => /(?:^|\/)entities\/wallets\/[^/]+\.md$/.test(file.path))
        .sort((a, b) => (a.path < b.path ? -1 : 1));
      const note = notes[Math.floor(notes.length / 2)];
      expect(note).toBeDefined();
      const { path, content } = note as CaseFile;
      const edited = `${content}\nSeen again in the second export.\n`;
      await measure(
        bench,
        `${label}-change-note`,
        () => void incremental.apply([{ type: "changed", path, content: edited }]),
        { afterEach: () => void incremental.apply([{ type: "changed", path, content }]) },
      );
    }, 600_000);

    test("a removed source file, with a live view open", async ({ bench }) => {
      const incremental = createIncrementalIndex(files);
      const queries = createQueryApi(incremental.index);
      const stop = queries.subscribe({ type: "neighbours", id: hub, ...VIEW }, () => {});
      // The hub's own wallet-history export: a thousand rows the hub's view is made of.
      const exported = files.filter((file) => file.path.endsWith("data/raw/orb/WAL-001.csv"));
      expect(exported.length).toBeGreaterThan(0);
      const removed = exported.map((file) => ({ type: "removed" as const, path: file.path }));
      const restored = exported.map((file) => ({ type: "added" as const, ...file }));
      await measure(
        bench,
        `${label}-remove-source`,
        () => queries.changed(incremental.apply(removed)),
        { afterEach: () => queries.changed(incremental.apply(restored)) },
      );
      stop();
    }, 600_000);

    test("queries", async ({ bench }) => {
      const queries = createQueryApi(index);
      const ordinary = ordinaryWallet(index);
      const whole = queries.neighbours(hub, { depth: 2 });
      // Depth 2 from the desk wallet reaches most of its desk: fifty times what a view draws.
      expect(whole.truncated).toBe(false);
      expect(whole.edges.length).toBeGreaterThan(50 * (VIEW.limit ?? 0));
      await measure(bench, `${label}-hub-view`, () => void queries.neighbours(hub, VIEW));
      await measure(bench, `${label}-ordinary-view`, () => void queries.neighbours(ordinary, VIEW));
      await measure(
        bench,
        `${label}-hub-depth2-uncapped`,
        () => void queries.neighbours(hub, { depth: 2 }),
        { slow: true },
      );
      await measure(bench, `${label}-search`, () => void queries.search("desk"));
    }, 600_000);
  });
}

benchmarks("launch-desk", () => generateLaunchDesk(1), 24_000);

benchmarks(
  "synthetic-50k",
  async () => {
    const files: CaseFile[] = [];
    const add = (folder: string, generated: CaseFile[]) => {
      for (const file of generated)
        files.push({ path: `${folder}/${file.path}`, content: file.content });
    };
    add("desk-1", await generateLaunchDesk(1));
    add("desk-2", await generateLaunchDesk(2));
    return files;
  },
  48_000,
);
