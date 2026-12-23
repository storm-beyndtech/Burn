import styles from "./VizAxis.module.css";

/** What the axis needs from a d3 scale (`scaleLinear`, `scaleTime`, `scaleUtc`). */
export type VizAxisScale<T extends number | Date> = {
  (value: T): number | undefined;
  ticks(count?: number): T[];
  tickFormat(count?: number): (value: T) => string;
  range(): number[];
};

export type VizAxisProps<T extends number | Date = number | Date> = {
  /** Numbers for amounts and counts, dates for time. */
  scale: VizAxisScale<T>;
  orientation: "top" | "bottom" | "left" | "right";
  /** How a tick reads; the scale's own format by default. */
  format?: (value: T) => string;
  className?: string;
};

/** Tick length and the gap to its label, in px: the axis's own geometry. */
const TICK = 4;
const GAP = 3;

/**
 * Axis ticks and labels styled from tokens: the strong line, muted Mono labels. Ticks come from
 * the d3 scale. Render inside an SVG, placed with a `g` transform at the chart's edge.
 */
export function VizAxis<T extends number | Date>({
  scale,
  orientation,
  format,
  className,
}: VizAxisProps<T>) {
  const horizontal = orientation === "top" || orientation === "bottom";
  // Few enough that Mono labels never touch: six across, five down.
  const count = horizontal ? 6 : 5;
  const label = format ?? scale.tickFormat(count);
  const [start = 0, end = 0] = scale.range();
  // Ticks point away from the chart: down under it, up over it, left of it, right of it.
  const sign = orientation === "bottom" || orientation === "right" ? 1 : -1;
  const ticks = scale
    .ticks(count)
    .map((value) => ({ value, at: scale(value) }))
    .filter(
      (tick): tick is { value: T; at: number } => tick.at !== undefined && Number.isFinite(tick.at),
    );

  return (
    <g
      data-testid="viz-axis"
      data-orientation={orientation}
      className={[styles.root, className].filter(Boolean).join(" ")}
      textAnchor={horizontal ? "middle" : sign > 0 ? "start" : "end"}
      // Nothing but the labels is filled; they set their own fill.
      fill="none"
    >
      {horizontal ? (
        <line className={styles.line} x1={start} x2={end} y1={0} y2={0} />
      ) : (
        <line className={styles.line} x1={0} x2={0} y1={start} y2={end} />
      )}
      {ticks.map(({ value, at }) => (
        <g
          key={value.valueOf()}
          data-testid="viz-axis-tick"
          transform={horizontal ? `translate(${at},0)` : `translate(0,${at})`}
        >
          {horizontal ? (
            <line className={styles.line} y2={sign * TICK} />
          ) : (
            <line className={styles.line} x2={sign * TICK} />
          )}
          <text
            className={styles.label}
            {...(horizontal
              ? { y: sign * (TICK + GAP), dy: sign > 0 ? "0.71em" : "0" }
              : { x: sign * (TICK + GAP), dy: "0.32em" })}
          >
            {label(value)}
          </text>
        </g>
      ))}
    </g>
  );
}
