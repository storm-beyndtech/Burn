import { expect, type Locator, type Page } from "@playwright/test";
import type { FrameReport } from "../../src/perf/probe";

/**
 * What the perf specs share (BW-06-14, BW-06-16): opening the perf page, timing an action to its
 * first paint, recording frames, and the gates. See README.md.
 */

const RESULTS = "test-results/perf";
/** A metric fails when it's more than 10% slower than the base branch's, and by more than its slack. */
const TOLERANCE = 1.1;
/**
 * What one commit's numbers differ by from run to run. A paint waits for the display's beat, so a
 * time to one, a frame's length and a freeze each move by a frame; a frame's work, by a few ms.
 * With 1ms for all, a commit measured against itself failed.
 */
const SLACK_MS = { frame: 17, work: 4 };
/** A metric over its limit is measured again, up to this many times, before it fails. */
const ATTEMPTS = 3;

// Node's, without its types: the app's tsconfig has the browser's.
interface Platform {
  process: {
    env: Record<string, string | undefined>;
    getBuiltinModule(id: "node:fs"): {
      existsSync(path: string): boolean;
      mkdirSync(path: string, options: { recursive: true }): void;
      readFileSync(path: string, encoding: "utf8"): string;
      writeFileSync(path: string, data: string): void;
    };
  };
}
const { process } = globalThis as unknown as Platform;
const { existsSync, mkdirSync, readFileSync, writeFileSync } = process.getBuiltinModule("node:fs");
const baselineFolder = process.env.PERF_BASELINE;
/** The budgets hold on a machine that draws on its GPU (PERF_GPU), not in software. */
export const budgets = process.env.PERF_BUDGETS === "1";
/**
 * Drawing on the GPU. In software a frame's length is the rasteriser's, seconds at these sizes,
 * so only the main thread's work per frame is held to the baseline; on a GPU the frame is too.
 */
const gpu = Boolean(process.env.PERF_GPU);
/** Chromium rounds a frame's time to 0.1ms, so a frame on the display's beat reads 16.7 or 16.8. */
const CLOCK_STEP_MS = 0.1;
/** Fewer pan and zoom steps, for runners that draw in software, where each frame takes seconds. */
const quick = process.env.PERF_QUICK === "1";

export type View = "graph" | "map";

/** The perf page with its view drawn, laid out, and still. */
export async function openPerfPage(page: Page, view: View, which = ""): Promise<Locator> {
  await page.goto(`/perf.html?view=${view}${which && `&case=${which}`}`);
  await expect
    .poll(() => page.evaluate(() => window.burnPerf.page?.counts().placed ?? 0), {
      timeout: 240_000,
    })
    .toBeGreaterThan(0);
  const root = page.getByTestId(view === "graph" ? "graph-view" : "operation-map");
  await expect(root).toHaveAttribute("aria-busy", "false", { timeout: 240_000 });
  await still(page);
  return page.getByTestId(view === "graph" ? "graph-stage" : "operation-stage");
}

/**
 * Waits until nothing has been drawn for a second, and for three frames: in software one frame can
 * last longer than that second, and work left for the next would count as the next action's paint.
 */
export async function still(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const from = window.burnPerf.lastPaint();
          for (let frame = 0; frame < 3; frame += 1) {
            await new Promise((resolve) => requestAnimationFrame(resolve));
          }
          const last = window.burnPerf.lastPaint();
          return last === from && performance.now() - (last ?? 0) > 1_000;
        }),
      // Labels settle a slice a frame, and in software a frame of the 20,000 nodes takes seconds.
      { timeout: 240_000 },
    )
    .toBe(true);
}

/** Milliseconds from an action (which returns the moment it acted) to the first paint after it. */
export async function toFirstPaint(page: Page, act: () => Promise<number>): Promise<number> {
  const at = await act();
  let painted: number | null = null;
  await expect
    .poll(
      async () => {
        painted = await page.evaluate((moment) => window.burnPerf.firstPaintAfter(moment), at);
        return painted;
      },
      { timeout: 30_000, intervals: [10] },
    )
    .not.toBeNull();
  await still(page);
  return (painted as unknown as number) - at;
}

/** Records the frames while `act` runs. */
export async function record(page: Page, act: () => Promise<void>): Promise<FrameReport> {
  await page.evaluate(() => window.burnPerf.start());
  await act();
  return page.evaluate(() => window.burnPerf.stop());
}

/** Paints in two seconds of doing nothing: the budget is none. */
export async function idlePaints(page: Page): Promise<number> {
  await still(page);
  const report = await record(page, () => page.waitForTimeout(2_000));
  return report.paints;
}

/**
 * Zooms in and out with the wheel, then drags away and back, over the stage's centre or `at`, in
 * fractions of its size. From empty canvas the drag pans; from a node it moves the node.
 */
export async function panAndZoom(page: Page, stage: Locator, at = { x: 0.5, y: 0.5 }) {
  const box = await stage.boundingBox();
  if (!box) throw new Error("the stage isn't on screen");
  const x = box.x + box.width * at.x;
  const y = box.y + box.height * at.y;
  await page.mouse.move(x, y);
  for (const delta of [-120, 120]) {
    for (let step = 0; step < (quick ? 3 : 8); step += 1) {
      await page.mouse.wheel(0, delta);
      await page.waitForTimeout(60);
    }
  }
  await page.mouse.down();
  await page.mouse.move(x + 240, y + 120, { steps: quick ? 10 : 40 });
  await page.mouse.move(x, y, { steps: quick ? 10 : 40 });
  await page.mouse.up();
  await page.waitForTimeout(400);
}

/** Camera steps out from a focused node to about the whole graph (FOCUS_MIN_RATIO, ZOOM_FACTOR). */
const STEPS_OUT = 4;

/**
 * The graph's busiest hub dragged out and round, with what hangs from it. The camera keys first put
 * it at the stage's centre, wherever the layout has it. Fails if no node moved: a drag that misses
 * the hub pans, which costs less and reads as a pass.
 */
export async function dragHub(page: Page, stage: Locator): Promise<FrameReport> {
  await page.evaluate(() => window.burnPerf.page?.hub(true));
  await stage.focus();
  for (const key of [".", ...Array<string>(STEPS_OUT).fill("-")]) {
    await page.keyboard.press(key);
    await still(page);
  }
  await page.evaluate(() => window.burnPerf.page?.hub(false));
  await still(page);
  const box = await stage.boundingBox();
  if (!box) throw new Error("the stage isn't on screen");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const steps = quick ? 10 : 40;
  await page.mouse.move(x, y);
  await still(page);
  await page.evaluate(() => window.burnPerf.page?.mark());
  const report = await record(page, async () => {
    await page.mouse.down();
    await page.mouse.move(x + 200, y, { steps });
    await page.mouse.move(x + 200, y + 120, { steps });
    await page.mouse.up();
    await page.waitForTimeout(1_000);
  });
  const moved = await page.evaluate(() => window.burnPerf.page?.moved() ?? 0);
  expect(moved, "the drag moved the canvas, not the hub").toBeGreaterThan(0);
  return report;
}

/** Sweeps the pointer over the stage, corner to corner, so what it crosses lights up. */
export async function hover(page: Page, stage: Locator) {
  const box = await stage.boundingBox();
  if (!box) throw new Error("the stage isn't on screen");
  const steps = quick ? 15 : 60;
  for (let step = 0; step <= steps; step += 1) {
    const share = 0.2 + (0.6 * step) / steps;
    await page.mouse.move(box.x + box.width * share, box.y + box.height * share);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(300);
}

/** Records Play running one pass of the case (REPLAY_MS) from before its first moment. */
export async function replay(page: Page): Promise<FrameReport> {
  await page.evaluate(() => window.burnPerf.page?.rewind());
  await still(page);
  return record(page, async () => {
    // It's over when the button offers Play again.
    const play = page.getByTestId("operation-map").getByRole("button", { name: "Play replay" });
    await play.click();
    // In software a frame can take seconds: wait for the clock to move, then for the pass to end.
    await expect
      .poll(() => page.evaluate(() => window.burnPerf.page?.cursor() ?? 0), { timeout: 120_000 })
      .toBeGreaterThan(0);
    await expect(play).toBeVisible({ timeout: 120_000 });
  });
}

/** One harness's numbers, written to test-results/perf/<view>.json, and held to the baseline. */
export class Results {
  readonly metrics: Record<string, number> = {};
  private readonly base: Record<string, number> | undefined;

  constructor(
    private readonly view: string,
    private readonly info: Record<string, unknown>,
  ) {
    const file = `${baselineFolder}/${view}.json`;
    this.base =
      baselineFolder && existsSync(file)
        ? (JSON.parse(readFileSync(file, "utf8")) as { metrics: Record<string, number> }).metrics
        : undefined;
  }

  /** A metric's limit: 10% (and the slack) over the base branch's, or none without a baseline. */
  private limit(name: string): number {
    const base = this.base?.[name];
    return base === undefined
      ? Number.POSITIVE_INFINITY
      : base * TOLERANCE + (name.endsWith("WorkP95") ? SLACK_MS.work : SLACK_MS.frame);
  }

  /** Checks a metric against the base branch's. A failure is soft: the rest are still measured. */
  private hold(name: string) {
    const base = this.base?.[name];
    const value = this.metrics[name];
    if (base === undefined || value === undefined) return;
    expect
      .soft(value, `${this.view} ${name}: ${value.toFixed(1)}ms against ${base.toFixed(1)}ms`)
      .toBeLessThanOrEqual(this.limit(name));
  }

  /** Measures a metric, again while it's over its limit, and keeps the best. */
  async measure(name: string, run: () => Promise<number>): Promise<number> {
    let best = await run();
    for (let attempt = 1; attempt < ATTEMPTS && best > this.limit(name); attempt += 1) {
      best = Math.min(best, await run());
    }
    this.metrics[name] = best;
    this.hold(name);
    return best;
  }

  /**
   * Records a stretch of frames as `<name>FrameP95`, `<name>WorkP95`, `<name>LagP95` and
   * `<name>Freeze`, again while a held one is over its limit, keeping the best of each. The work is
   * always held; the rest on a GPU only.
   */
  async measureFrames(name: string, run: () => Promise<FrameReport>) {
    const frame = `${name}FrameP95`;
    const work = `${name}WorkP95`;
    const drawn = [frame, `${name}LagP95`, `${name}Freeze`];
    const over = () =>
      [work, ...(gpu ? drawn : [])].some((each) => (this.metrics[each] ?? 0) > this.limit(each));
    for (let attempt = 0; attempt < ATTEMPTS && (attempt === 0 || over()); attempt += 1) {
      const report = await run();
      const measured = [report.workP95, report.frameP95, report.lagP95, report.freeze];
      for (const [at, each] of [work, ...drawn].entries()) {
        const best = this.metrics[each] ?? Number.POSITIVE_INFINITY;
        this.metrics[each] = Math.min(best, measured[at] as number);
      }
    }
    this.hold(work);
    if (gpu) for (const each of drawn) this.hold(each);
  }

  /** Holds a metric to its 08-guardrails budget, when the run measures budgets. */
  budget(name: string, most: number) {
    const value = this.metrics[name];
    if (!budgets || value === undefined) return;
    expect
      .soft(value, `${this.view} ${name}: ${value.toFixed(1)}ms, budget ${most}ms`)
      .toBeLessThan(most + CLOCK_STEP_MS + 0.01);
  }

  write() {
    mkdirSync(RESULTS, { recursive: true });
    writeFileSync(
      `${RESULTS}/${this.view}.json`,
      `${JSON.stringify({ view: this.view, ...this.info, metrics: this.metrics }, null, 2)}\n`,
    );
  }
}
