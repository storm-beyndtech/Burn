/**
 * The 10% gate, shared by the index benchmarks (BW-04-16) and the viz projections' (BW-06-16).
 *
 * With BENCH_BASELINE naming a folder of results from another run, a benchmark is compared with
 * the result of the same name. One process can run a whole benchmark faster or slower than the
 * next process running the same code, so one lucky baseline could fail every retry. A benchmark
 * over the limit is therefore measured again on both sides, each in a new process: this package,
 * and the same package in BENCH_BASE_CHECKOUT, the checkout the baseline came from.
 */
import { type BaselineData, type Bench, expect } from "vitest";

/** The most a run may slow down before it fails: the median, against the baseline's. */
const TOLERANCE = 1.1;
/**
 * How many times a benchmark over the limit is measured, on both sides, before it fails. After
 * three, code that hadn't changed still failed now and then: the noisiest differ by a fifth.
 */
const ATTEMPTS = 7;
const RESULTS = "test-results/bench";

/** Slow work (builds) runs a fixed number of times; quick work runs for a second. */
const SLOW = { iterations: 8, time: 0, warmupIterations: 2, warmupTime: 0 };
const QUICK = { iterations: 64, time: 1_000 };

type Env = Record<string, string | undefined>;
interface Platform {
  process: {
    env: Env;
    execPath: string;
    cwd(): string;
    getBuiltinModule(id: "node:fs"): {
      existsSync(path: string): boolean;
      readFileSync(path: string, encoding: "utf8"): string;
      rmSync(path: string, options: { force: boolean }): void;
    };
    getBuiltinModule(id: "node:child_process"): {
      execFile(
        file: string,
        args: string[],
        options: { cwd: string; env: Env; maxBuffer: number },
        done: (error: Error | null, stdout: string, stderr: string) => void,
      ): void;
    };
  };
}
const { process } = globalThis as unknown as Platform;
const fs = process.getBuiltinModule("node:fs");
const { execFile } = process.getBuiltinModule("node:child_process");

/** One benchmark's result in a folder, or nothing when it has none. */
function read(folder: string, name: string): BaselineData | undefined {
  const file = `${folder}/${name}.json`;
  return fs.existsSync(file)
    ? (JSON.parse(fs.readFileSync(file, "utf8")) as BaselineData)
    : undefined;
}

/** The middle value, or the mean of the middle two. */
function middle(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  const upper = sorted[half] ?? Number.NaN;
  return sorted.length % 2 ? upper : ((sorted[half - 1] ?? Number.NaN) + upper) / 2;
}

/** Runs the current test again in a new process, in one package, and reads a benchmark's median. */
async function again(folder: string, name: string): Promise<number> {
  const test = expect.getState().currentTestName ?? "";
  const pattern = `^${test.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`;
  // The child is a run of its own: not this run's worker, and with nothing to compare with.
  const env: Env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !/^(?:VITEST|BENCH_|NODE_OPTIONS$)/.test(key)),
  );
  env.BENCH_ONLY = name;
  // An old result must not pass for a new one when the run writes nothing.
  fs.rmSync(`${folder}/${RESULTS}/${name}.json`, { force: true });
  const output = await new Promise<string>((resolve) => {
    execFile(
      process.execPath,
      [`${folder}/node_modules/vitest/vitest.mjs`, "bench", "--run", "-t", pattern],
      { cwd: folder, env, maxBuffer: 2 ** 26 },
      (_error, stdout, stderr) => resolve(`${stdout}\n${stderr}`),
    );
  });
  const result = read(`${folder}/${RESULTS}`, name);
  if (!result)
    throw new Error(`${name}: measuring it again in ${folder} gave no result\n${output}`);
  return result.latency.p50;
}

/**
 * Runs one benchmark, writes its result, holds it to the baseline when there is one, and gives
 * its median. The name is the result's file name, so it stays the same from run to run. A failure
 * is soft: the benchmarks after it still run and write their numbers.
 */
export async function measure(
  bench: Bench,
  name: string,
  fn: () => void,
  options: { slow?: boolean; beforeEach?: () => void; afterEach?: () => void } = {},
): Promise<number> {
  const { BENCH_BASELINE: folder, BENCH_BASE_CHECKOUT: checkout, BENCH_ONLY: only } = process.env;
  // Measuring one benchmark again: the others in its test have nothing to add.
  if (only && only !== name) return Number.NaN;
  const { slow, ...hooks } = options;
  const run = slow ? SLOW : QUICK;
  const head = bench(name, { writeResult: `${RESULTS}/${name}.json`, ...hooks }, fn);
  const base = folder ? read(folder, name) : undefined;
  if (!base) return (await head.run(run)).latency.p50;

  const first = await bench.compare(
    bench.from(`${name} (base)`, () => base),
    head,
    run,
  );
  const heads = [first.get(name).latency.p50];
  const bases = [base.latency.p50];
  const over = () => middle(heads) > middle(bases) * TOLERANCE;
  const here = process.cwd().replaceAll("\\", "/");
  const there = checkout && `${checkout}/packages/${here.split("/").at(-1)}`;
  while (over() && heads.length < ATTEMPTS) {
    // One after the other: side by side they would slow each other down.
    if (there) bases.push(await again(there, name));
    heads.push(await again(here, name));
  }
  const list = (values: number[]) => values.map((value) => value.toFixed(3)).join(", ");
  expect
    .soft(middle(heads), `${name}: medians ${list(heads)}ms against ${list(bases)}ms`)
    .toBeLessThanOrEqual(middle(bases) * TOLERANCE);
  return middle(heads);
}
