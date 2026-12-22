/** A press that moves less than this, in px, is a click on the clock, not a brush. */
export const BRUSH_MIN_PX = 4;

/** A press on the chart, from where it went down to where the pointer is now, in plot px. */
export interface Press {
  from: number;
  to: number;
}

/** What letting go of a press does: move the shared clock, or set the shared time window. */
export type BrushOutcome =
  | { kind: "seek"; time: number }
  | { kind: "window"; window: readonly [number, number] };

/** A pointer's x on the plot: inside it, whatever the pointer did outside. */
export const onPlot = (x: number, plotWidth: number) => Math.min(plotWidth, Math.max(0, x));

/** The span a press covers, left to right: where its outline starts and how wide it is. */
export function pressSpan({ from, to }: Press): { x: number; width: number } {
  return { x: Math.min(from, to), width: Math.abs(to - from) };
}

/**
 * What a press does when it is let go (BW-06-17). Under `minPx` it is a click and moves the clock
 * to where it went down; otherwise its span, in either direction, becomes the window, earlier end
 * first. `timeAt` turns plot px into case time; both ends are kept on the plot, so inside the case.
 */
export function release(
  press: Press,
  plotWidth: number,
  timeAt: (x: number) => number,
  minPx = BRUSH_MIN_PX,
): BrushOutcome {
  const from = onPlot(press.from, plotWidth);
  const to = onPlot(press.to, plotWidth);
  if (Math.abs(to - from) < minPx) return { kind: "seek", time: timeAt(from) };
  const [left, right] = from < to ? [from, to] : [to, from];
  return { kind: "window", window: [timeAt(left), timeAt(right)] };
}
