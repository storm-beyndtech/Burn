/**
 * BW-06-14, BW-06-16: what the perf harness reads off the page. Installed before anything draws:
 * every WebGL draw call and 2D canvas clear is counted, and draws that land together make one paint; every animation
 * frame's callbacks are timed. e2e/perf drives the views and reads the numbers through `burnPerf`.
 */

/** What one recorded stretch of frames gives. Milliseconds, except the counts. */
export interface FrameReport {
  /** Frames that painted while recording. */
  frames: number;
  /**
   * The 95th percentile of how long each painting frame lasted, to the next frame: what a user sees
   * as smoothness. Frames that drew nothing are left out, so waiting doesn't flatter the number.
   */
  frameP95: number;
  /** The 95th percentile of each frame's animation-frame work on the main thread. */
  workP95: number;
  /** Paints while recording: frames in which something was drawn. */
  paints: number;
  /**
   * The 95th percentile of how long after a painting frame began the GPU had finished it. The page
   * is asked for its next frame however far behind the GPU is, so only this shows that it is.
   */
  lagP95: number;
  /** The longest the page went without a frame: what a user feels as a freeze. */
  freeze: number;
}

/** Draw calls closer together than this belong to one paint. */
const PAINT_GAP_MS = 4;

const paintTimes: number[] = [];
let lastDraw = Number.NEGATIVE_INFINITY;
let recording = false;
let startedAt = 0;
let intervals: number[] = [];
let work = new Map<number, number>();
let lags: number[] = [];
let freeze = 0;
/** The probe's own context, made on the first recording. The GPU takes what every context asks in turn. */
let gl: WebGL2RenderingContext | null | undefined;

/** Notes when the GPU has finished what it was asked for so far, for the frame that began at `from`. */
function whenFinished(from: number) {
  gl ??= document.createElement("canvas").getContext("webgl2");
  if (!gl) return;
  const context = gl;
  context.clear(context.COLOR_BUFFER_BIT);
  const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
  context.flush();
  if (!fence) return;
  const mine = lags;
  const look = () => {
    if (context.clientWaitSync(fence, 0, 0) === context.TIMEOUT_EXPIRED) {
      setTimeout(look, 4);
      return;
    }
    context.deleteSync(fence);
    mine.push(performance.now() - from);
    waiting -= 1;
  };
  waiting += 1;
  setTimeout(look, 0);
}
let waiting = 0;

function drew() {
  const now = performance.now();
  if (now - lastDraw > PAINT_GAP_MS) paintTimes.push(now);
  lastDraw = now;
}

const DRAWS = ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"];
for (const context of [globalThis.WebGLRenderingContext, globalThis.WebGL2RenderingContext]) {
  if (!context) continue;
  const prototype = context.prototype as unknown as Record<string, unknown>;
  for (const name of DRAWS) {
    const native = prototype[name];
    if (typeof native !== "function") continue;
    prototype[name] = function (this: unknown, ...args: unknown[]) {
      drew();
      return native.apply(this, args);
    };
  }
}

// The case map draws on a 2D canvas (BW-06-28): each of its frames clears the canvas once. One not
// in the page, a comet's dot being prepared, isn't a paint.
const nativeClear = CanvasRenderingContext2D.prototype.clearRect;
CanvasRenderingContext2D.prototype.clearRect = function (...args) {
  if (this.canvas.isConnected) drew();
  return nativeClear.apply(this, args);
};

// Each frame's callbacks share the frame's timestamp; their run times add up to the frame's work.
const nativeFrame = window.requestAnimationFrame.bind(window);
window.requestAnimationFrame = (callback) =>
  nativeFrame((time) => {
    const started = performance.now();
    try {
      callback(time);
    } finally {
      if (recording) work.set(time, (work.get(time) ?? 0) + performance.now() - started);
    }
  });

function p95(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)] as number;
}

export const probe = {
  /** The first paint at or after a moment, or null while nothing has been drawn since. */
  firstPaintAfter(moment: number): number | null {
    return paintTimes.find((time) => time >= moment) ?? null;
  },
  /** When the last paint was, so a caller can wait for drawing to stop. */
  lastPaint(): number | null {
    return paintTimes.at(-1) ?? null;
  },
  /** Starts recording frames. */
  start() {
    recording = true;
    startedAt = performance.now();
    intervals = [];
    work = new Map();
    lags = [];
    freeze = 0;
    let previous: number | null = null;
    const tick = (time: number) => {
      if (!recording) return;
      const painted = (paintTimes.at(-1) ?? Number.NEGATIVE_INFINITY) >= (previous ?? time);
      if (previous !== null) freeze = Math.max(freeze, time - previous);
      if (previous !== null && painted) {
        intervals.push(time - previous);
        whenFinished(previous);
      }
      previous = time;
      nativeFrame(tick);
    };
    nativeFrame(tick);
  },
  /** Stops recording and reports the stretch, once the GPU has finished its last frame. */
  async stop(): Promise<FrameReport> {
    recording = false;
    while (waiting > 0) await new Promise((resolve) => setTimeout(resolve, 10));
    return {
      frames: intervals.length,
      frameP95: p95(intervals),
      workP95: p95([...work.values()]),
      paints: paintTimes.filter((time) => time >= startedAt).length,
      lagP95: p95(lags),
      freeze,
    };
  },
};
