import type { AgentRun, CaseIndex } from "@burn/case-model";
import { FilterChip, VisuallyHidden } from "@burn/ui";
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
// The keyboard module alone: the part's index would bring sigma into a view that draws none.
import { selectMode } from "../../parts/SigmaStage/keyboard";
import { VizAxis } from "../../parts/VizAxis";
import { VizTooltip } from "../../parts/VizTooltip";
import { clockScale, createCaseClock } from "../../projections/clock";
import {
  firstAtOrAfter,
  pastLastAtOrBefore,
  projectTimeline,
  type TimelineEvent,
} from "../../projections/timeline";
import {
  type SelectionStore,
  selection as sessionSelection,
  useSelection,
} from "../../store/selection";
import { release as letGo, onPlot, type Press, pressSpan } from "./brush";
import styles from "./TimelineView.module.css";

export type TimelineViewProps = {
  /** The case's knowledge-graph index; null while the case loads. */
  index: CaseIndex | null;
  /** Why the case couldn't be read. Shown instead of the timeline. */
  error?: string | null;
  /** The case's agent runs, read from `agent-runs.jsonl` (ADR-021): they aren't in the index. */
  runs?: readonly AgentRun[];
  /** The selection every view shares, with the time window and the replay's clock; the session's store by default. */
  store?: SelectionStore;
  className?: string;
};

/**
 * The chart's geometry in px: the lane labels' column, room on the right for the axis's last
 * label to sit centred on its tick, the lanes and the axis band under them.
 */
const LABELS = 104;
/** The lane labels sit this far in from the panel's edge, as the header's counts do. */
const INSET = 12;
const PAD = 40;
const LANE = { observations: 28, transfers: 48, runs: 24 } as const;
const AXIS = 24;
/** The replay fills its clock's density with the ember at 18% (`.ws-clock__density path`). */
const DENSITY_OPACITY = 0.18;
/** One density bar per this many px. */
const BIN_PX = 4;
/** The width the chart assumes until it has measured itself. */
const FALLBACK_WIDTH = 640;
/** The replay's markers are 9px across (`.ws-clock button`); the CSS grows an active one by half. */
const MARKER_R = 4.5;
/** The replay's head dot is 8px across (`.ws-clock__head::before`). */
const HEAD_DOT_R = 4;
/** One instant still needs a span to draw on: half an hour each side of it. */
const LONE_SPAN = 1_800_000;
/** An arrow key moves the clock a hundredth of its length; Shift or Page Up and Down a tenth. */
const STEP_SHARE = 0.01;
const PAGE_SHARE = 0.1;
/** A wait's label: a Mono character's width at `--text-xs`, and the gap each side of it. */
const WAIT_CHAR_PX = 7;
const WAIT_GAP_PX = 6;
/** A wait drawn narrower than this is hatched but not named: its name would float over the bars. */
const WAIT_LEAST_PX = 10;
/** The hatch that marks a folded wait, in px, as the replay's `.ws-clock__break` spaces it. */
const HATCH = 5;
/** The waits' labels sit at the top of the transfers lane, above the density's low bars. */
const WAIT_Y = LANE.observations + 8;
const NO_RUNS: readonly AgentRun[] = [];

const RESULT_LABEL: Record<AgentRun["result"], string> = {
  ok: "Done",
  error: "Failed",
  cancelled: "Cancelled",
};

const iso = (time: number) => new Date(time).toISOString();
/** `2026-06-01 03:00`: the day and minute, in UTC as every case time is. */
const minute = (time: number) => iso(time).slice(0, 16).replace("T", " ");
const second = (time: number) => iso(time).slice(0, 19).replace("T", " ");
/** The window as the chip names it: the day once when both ends share it, the minutes, UTC. */
export function windowLabel([from, to]: readonly [number, number]) {
  const start = minute(from);
  const end = minute(to);
  return start.slice(0, 10) === end.slice(0, 10)
    ? `${start}–${end.slice(11)} UTC`
    : `${start} – ${end} UTC`;
}
const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

/** The plot's width, measured, and kept up to date as the panel resizes. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    setWidth(element.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

type Tip = { x: number; y: number; rows: { label: string; value: string }[] };

/**
 * The case's events on a time axis, ported from the replay's dock clock (09-visualization): the
 * transfers as a density strip in the ember, the observations as the replay's markers, the agent
 * runs as spans, and the replay's clock head at the shared cursor (BW-06-20). A click on the chart
 * moves the clock, so the map follows; a drag brushes the shared time window, which the map, the
 * graph, the Sankey and the heatmap filter to, and the chip above names it and clears it.
 *
 * It reads and writes the shared selection: a marker picked here is picked everywhere and moves the
 * clock to it, as the replay's do, and the selected or hovered wallets' transfers are drawn as
 * ember ticks over the density.
 */
export function TimelineView({
  index,
  error = null,
  runs = NO_RUNS,
  store = sessionSelection,
  className,
}: TimelineViewProps) {
  const selectedIds = useSelection((s) => s.selectedIds, store);
  const hoveredId = useSelection((s) => s.hoveredId, store);
  const timeWindow = useSelection((s) => s.timeWindow, store);
  const cursor = useSelection((s) => s.cursor, store);

  // Nothing to project while the case is loading or couldn't be read.
  const timeline = useMemo(
    () => (index && !error ? projectTimeline(index, runs).current : null),
    [index, error, runs],
  );
  const groups = useMemo(() => {
    const transfers: TimelineEvent[] = [];
    const observations: TimelineEvent[] = [];
    const agentRuns: TimelineEvent[] = [];
    for (const event of timeline?.events ?? []) {
      if (event.kind === "transfer") transfers.push(event);
      else if (event.kind === "observation") observations.push(event);
      else agentRuns.push(event);
    }
    return { transfers, observations, agentRuns };
  }, [timeline]);
  const runsById = useMemo(() => new Map(runs.map((run) => [`run:${run.id}`, run])), [runs]);

  // The elastic clock (BW-06-26): a wait folds, a burst opens up.
  const elastic = useMemo(() => {
    const times: number[] = [];
    for (const event of timeline?.events ?? []) {
      times.push(event.time);
      if (event.end !== undefined) times.push(event.end);
    }
    const made = createCaseClock(times);
    if (!made || made.domain[1] > made.domain[0]) return made;
    const [lone] = made.domain;
    return createCaseClock([lone - LONE_SPAN, lone, lone + LONE_SPAN]);
  }, [timeline]);
  const domain = elastic?.domain ?? null;

  const hatch = useId();
  const [plotRef, measured] = useWidth();
  const width = measured > 0 ? measured : FALLBACK_WIDTH;
  const plotWidth = Math.max(0, width - LABELS - PAD);
  const scale = useMemo(
    () => (elastic ? clockScale(elastic, plotWidth) : null),
    [elastic, plotWidth],
  );

  const showRuns = groups.agentRuns.length > 0;
  const top = { observations: 0, transfers: LANE.observations };
  const runsTop = LANE.observations + LANE.transfers;
  const plotHeight = runsTop + (showRuns ? LANE.runs : 0);
  const height = plotHeight + AXIS;

  // Density: transfers per bar, as tall as the busiest bar allows, as the replay draws its clock.
  const density = useMemo(() => {
    if (!elastic || plotWidth <= 0) return "";
    const bins = new Array<number>(Math.max(1, Math.floor(plotWidth / BIN_PX))).fill(0);
    for (const event of groups.transfers) {
      const at = Math.min(bins.length - 1, Math.floor(elastic.placeOf(event.time) * bins.length));
      bins[at] = (bins[at] ?? 0) + 1;
    }
    const most = Math.max(1, ...bins);
    const step = plotWidth / bins.length;
    const base = LANE.transfers - 2;
    const rise = LANE.transfers - 6;
    let path = `M0 ${base}`;
    bins.forEach((count, at) => {
      const y = base - (count / most) * rise;
      path += `L${at * step} ${y}L${(at + 1) * step} ${y}`;
    });
    return `${path}L${plotWidth} ${base}Z`;
  }, [elastic, plotWidth, groups.transfers]);

  // The selected or hovered wallets' transfers, as ticks over the density.
  const marked = useMemo(() => {
    const ids = new Set(selectedIds);
    if (hoveredId) ids.add(hoveredId);
    if (ids.size === 0) return [];
    return groups.transfers.filter((event) => event.nodes.some((node) => ids.has(node)));
  }, [groups.transfers, selectedIds, hoveredId]);

  const inWindow = useMemo(() => {
    if (!timeWindow || !timeline) return null;
    const [from, to] = timeWindow;
    const count = (events: readonly TimelineEvent[]) =>
      pastLastAtOrBefore(events, to) - firstAtOrAfter(events, from);
    return {
      transfers: count(groups.transfers),
      observations: count(groups.observations),
    };
  }, [timeWindow, timeline, groups]);

  // The clock: the store's cursor, shared with the map; null is the end of the case.
  const clamp = (time: number) => (domain ? Math.min(domain[1], Math.max(domain[0], time)) : time);
  const at = domain ? clamp(cursor ?? domain[1]) : 0;
  const seek = (time: number) => store.getState().setCursor(clamp(time));

  // A press on the chart: let go where it started and the clock moves there; drag and the span
  // between becomes the time window (the rules are brush.ts's, BW-06-17).
  const [brush, setBrush] = useState<Press | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const xOf = (clientX: number) => {
    const box = svg.current?.getBoundingClientRect();
    return onPlot(clientX - ((box?.left ?? 0) + LABELS), plotWidth);
  };
  const press = (event: PointerEvent<SVGRectElement>) => {
    if (!domain || event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const x = xOf(event.clientX);
    setBrush({ from: x, to: x });
    setTip(null);
  };
  const move = (event: PointerEvent<SVGRectElement>) => {
    if (brush) setBrush({ ...brush, to: xOf(event.clientX) });
    else showDensityTip(event);
  };
  const release = () => {
    if (!brush || !scale) return;
    setBrush(null);
    const outcome = letGo(brush, plotWidth, (x) => scale.invert(x).getTime());
    if (outcome.kind === "seek") seek(outcome.time);
    else store.getState().setTimeWindow(outcome.window);
  };

  // Hover over the strip: how many transfers fall under the pointer's bar.
  const [tip, setTip] = useState<Tip | null>(null);
  const showDensityTip = (event: PointerEvent<SVGRectElement>) => {
    if (!scale) return;
    const bar = Math.floor(xOf(event.clientX) / BIN_PX) * BIN_PX;
    const from = scale.invert(bar).getTime();
    const to = scale.invert(bar + BIN_PX).getTime();
    const count = pastLastAtOrBefore(groups.transfers, to) - firstAtOrAfter(groups.transfers, from);
    const box = svg.current?.getBoundingClientRect();
    setTip({
      x: event.clientX - (box?.left ?? 0),
      y: event.clientY - (box?.top ?? 0),
      rows: [
        { label: "Transfers", value: String(count) },
        { label: "From", value: `${second(from)} UTC` },
      ],
    });
  };

  // The clock by keyboard, on the chart: the arrows step it, Home and End go to the ends.
  const onClockKey = (event: KeyboardEvent<SVGRectElement>) => {
    if (!domain || !elastic) return;
    const place = elastic.placeOf(at);
    const moved = (share: number) => elastic.timeAt(place + share);
    const step = event.shiftKey ? PAGE_SHARE : STEP_SHARE;
    const next = {
      ArrowRight: moved(step),
      ArrowUp: moved(step),
      ArrowLeft: moved(-step),
      ArrowDown: moved(-step),
      PageUp: moved(PAGE_SHARE),
      PageDown: moved(-PAGE_SHARE),
      Home: domain[0],
      End: domain[1],
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    seek(next);
  };

  // The observation markers: one Tab stop, the arrow keys move between them, as a toolbar's do.
  const [focusAt, setFocusAt] = useState(0);
  const markers = useRef<(SVGGElement | null)[]>([]);
  const labelOf = (id: string) =>
    index?.graph.hasNode(id) ? index.graph.getNodeAttributes(id).label : id;
  const showMarkerTip = (event: TimelineEvent, x: number) =>
    setTip({
      x: LABELS + x,
      y: top.observations + LANE.observations,
      rows: [
        { label: "Observation", value: labelOf(event.id) },
        { label: "Time", value: `${second(event.time)} UTC` },
      ],
    });
  // As the replay's markers: picking one selects it and moves the clock to it.
  const pick = (event: TimelineEvent, keys: Parameters<typeof selectMode>[0]) => {
    store.getState().select([event.id], selectMode(keys));
    seek(event.time);
  };
  const onMarkerKey = (key: KeyboardEvent<SVGGElement>, place: number, event: TimelineEvent) => {
    if (key.key === "Enter" || key.key === " ") {
      key.preventDefault();
      pick(event, key);
      return;
    }
    const last = groups.observations.length - 1;
    const next = {
      ArrowRight: Math.min(last, place + 1),
      ArrowLeft: Math.max(0, place - 1),
      Home: 0,
      End: last,
    }[key.key];
    if (next === undefined) return;
    key.preventDefault();
    setFocusAt(next);
    markers.current[next]?.focus();
  };

  const onRootKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && timeWindow) {
      event.preventDefault();
      store.getState().setTimeWindow(null);
    }
  };

  let status: "loading" | "error" | "empty" | "default";
  let message: ReactNode = null;
  if (error) {
    status = "error";
    message = (
      <p className={styles.message} role="alert">
        The case couldn't be read: {error}
      </p>
    );
  } else if (!index) {
    status = "loading";
    message = <p className={styles.message}>Loading the case…</p>;
  } else if (!domain) {
    status = "empty";
    message = <p className={styles.message}>This case has no dated events yet.</p>;
  } else {
    status = "default";
  }

  const selected = new Set(selectedIds);
  const windowX = timeWindow && scale ? [scale(timeWindow[0]), scale(timeWindow[1])] : null;
  const brushSpan = brush ? pressSpan(brush) : null;
  const headX = scale?.(at) ?? 0;
  // The waits, and the labels with room for them: one too narrow to see, or that would
  // touch the last, is left out.
  let labelled = Number.NEGATIVE_INFINITY;
  const waits = (elastic?.breaks ?? []).map((wait) => {
    const x = wait.from * plotWidth;
    const span = (wait.to - wait.from) * plotWidth;
    const half = (wait.label.length * WAIT_CHAR_PX) / 2 + WAIT_GAP_PX;
    const middle = x + span / 2;
    const named =
      span >= WAIT_LEAST_PX &&
      middle - half > labelled &&
      middle - half > 0 &&
      middle + half < plotWidth;
    if (named) labelled = middle + half;
    return { ...wait, x, span, named };
  });
  const undated = timeline?.undated.length ?? 0;

  return (
    // A group, not a landmark: a layout can hold several timelines, and the panel names the view.
    // biome-ignore lint/a11y/useSemanticElements: a view, not a form fieldset
    <div
      role="group"
      className={[styles.root, className].filter(Boolean).join(" ")}
      aria-label="Timeline"
      aria-busy={status === "loading"}
      data-state={status}
      data-testid="timeline-view"
      onKeyDown={onRootKey}
    >
      {status === "default" && (
        <div className={styles.header}>
          <p className={styles.counts}>
            {plural(groups.transfers.length, "transfer")} ·{" "}
            {plural(groups.observations.length, "observation")}
            {showRuns && ` · ${plural(groups.agentRuns.length, "agent run")}`}
            {undated > 0 && ` · ${undated} undated`}
            {inWindow && ` · ${inWindow.transfers} and ${inWindow.observations} in the window`}
          </p>
          {timeWindow && (
            <FilterChip
              icon="timeline"
              label={windowLabel(timeWindow)}
              onRemove={() => store.getState().setTimeWindow(null)}
            />
          )}
        </div>
      )}

      <div ref={plotRef} className={styles.plot} hidden={status !== "default"}>
        {status === "default" && domain && scale && (
          // biome-ignore lint/a11y/useSemanticElements: an SVG chart; its parts are the controls
          <svg
            ref={svg}
            className={styles.chart}
            width={width}
            height={height}
            role="group"
            aria-label={`Events from ${minute(domain[0])} to ${minute(domain[1])} UTC`}
            data-testid="timeline-chart"
          >
            <g className={styles.laneLabels}>
              <text x={INSET} y={top.observations + LANE.observations / 2}>
                Observations
              </text>
              <text x={INSET} y={top.transfers + LANE.transfers / 2}>
                Transfers
              </text>
              {showRuns && (
                <text x={INSET} y={runsTop + LANE.runs / 2}>
                  Agent runs
                </text>
              )}
            </g>

            <defs>
              <pattern
                id={hatch}
                width={HATCH}
                height={HATCH}
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(30)"
              >
                <line className={styles.hatch} x1={0} x2={0} y1={0} y2={HATCH} />
              </pattern>
            </defs>

            <g transform={`translate(${LABELS},0)`}>
              {waits.map((wait) => (
                <g key={wait.start} data-testid="timeline-break">
                  <rect
                    x={wait.x}
                    width={wait.span}
                    y={0}
                    height={plotHeight}
                    fill={`url(#${hatch})`}
                  />
                  {wait.named && (
                    <text className={styles.wait} x={wait.x + wait.span / 2} y={WAIT_Y}>
                      {wait.label}
                    </text>
                  )}
                </g>
              ))}
              {windowX && (
                <rect
                  className={styles.window}
                  data-testid="timeline-window"
                  x={Math.max(0, windowX[0] ?? 0)}
                  width={Math.max(1, (windowX[1] ?? 0) - Math.max(0, windowX[0] ?? 0))}
                  y={0}
                  height={plotHeight}
                />
              )}

              <g transform={`translate(0,${top.transfers})`}>
                <line
                  className={styles.rail}
                  x1={0}
                  x2={plotWidth}
                  y1={LANE.transfers - 2}
                  y2={LANE.transfers - 2}
                />
                <path
                  className={styles.density}
                  data-testid="timeline-density"
                  d={density}
                  fillOpacity={DENSITY_OPACITY}
                />
                {marked.map((event) => (
                  <line
                    key={event.id}
                    className={styles.tick}
                    data-testid="timeline-mark"
                    x1={scale(event.time)}
                    x2={scale(event.time)}
                    y1={6}
                    y2={LANE.transfers - 2}
                  />
                ))}
              </g>

              {showRuns && (
                <g transform={`translate(0,${runsTop})`}>
                  {groups.agentRuns.map((event) => {
                    const run = runsById.get(event.id);
                    const x = scale(event.time);
                    const end = scale(event.end ?? event.time);
                    return (
                      <rect
                        key={event.id}
                        className={styles.run}
                        data-result={run?.result}
                        data-testid="timeline-run"
                        x={x}
                        width={Math.max(2, end - x)}
                        y={LANE.runs / 2 - 3}
                        height={6}
                        onPointerEnter={() =>
                          run &&
                          setTip({
                            x: LABELS + x,
                            y: runsTop + LANE.runs,
                            rows: [
                              { label: "Agent", value: run.agent },
                              { label: "Result", value: RESULT_LABEL[run.result] },
                              { label: "Started", value: `${second(event.time)} UTC` },
                            ],
                          })
                        }
                        onPointerLeave={() => setTip(null)}
                      />
                    );
                  })}
                </g>
              )}

              {/* The clock, which takes the presses and drags across the lanes, under the markers. */}
              <rect
                className={styles.clock}
                data-testid="timeline-clock"
                x={0}
                y={0}
                width={plotWidth}
                height={plotHeight}
                role="slider"
                tabIndex={0}
                aria-label="Case clock"
                aria-valuemin={domain[0]}
                aria-valuemax={domain[1]}
                aria-valuenow={at}
                aria-valuetext={`${second(at)} UTC. Drag to set the time window.`}
                onKeyDown={onClockKey}
                onPointerDown={press}
                onPointerMove={move}
                onPointerUp={release}
                onPointerCancel={() => setBrush(null)}
                onPointerLeave={() => !brush && setTip(null)}
              />
              {brushSpan && (
                <rect
                  className={styles.brush}
                  data-testid="timeline-brushing"
                  x={brushSpan.x}
                  width={Math.max(1, brushSpan.width)}
                  y={0}
                  height={plotHeight}
                />
              )}

              {/* The replay's head: a 2px ember line with a dot on top, at the shared cursor. */}
              <g
                className={styles.head}
                data-testid="timeline-head"
                transform={`translate(${headX},0)`}
              >
                <line x1={0} x2={0} y1={HEAD_DOT_R} y2={plotHeight} />
                <circle cy={HEAD_DOT_R} r={HEAD_DOT_R} />
              </g>

              <g
                role="toolbar"
                aria-label="Observations"
                transform={`translate(0,${top.observations + LANE.observations / 2})`}
              >
                <line className={styles.rail} x1={0} x2={plotWidth} y1={0} y2={0} />
                {groups.observations.map((event, place) => {
                  const x = scale(event.time);
                  const label = labelOf(event.id);
                  const active = selected.has(event.id) || hoveredId === event.id;
                  return (
                    // biome-ignore lint/a11y/useSemanticElements: an SVG marker; SVG has no button
                    <g
                      key={event.id}
                      ref={(element) => {
                        markers.current[place] = element;
                      }}
                      role="button"
                      tabIndex={place === focusAt ? 0 : -1}
                      aria-label={`${label}, ${second(event.time)} UTC`}
                      aria-pressed={selected.has(event.id)}
                      className={styles.marker}
                      data-active={active ? "" : undefined}
                      data-testid="timeline-marker"
                      transform={`translate(${x},0)`}
                      onClick={(click) => pick(event, click)}
                      onKeyDown={(key) => onMarkerKey(key, place, event)}
                      onFocus={() => {
                        setFocusAt(place);
                        store.getState().hover(event.id);
                        showMarkerTip(event, x);
                      }}
                      onBlur={() => {
                        store.getState().hover(null);
                        setTip(null);
                      }}
                      onPointerEnter={() => {
                        store.getState().hover(event.id);
                        showMarkerTip(event, x);
                      }}
                      onPointerLeave={() => {
                        store.getState().hover(null);
                        setTip(null);
                      }}
                    >
                      <circle r={MARKER_R} />
                    </g>
                  );
                })}
              </g>
            </g>

            <g transform={`translate(${LABELS},${plotHeight})`}>
              <VizAxis scale={scale} orientation="bottom" />
            </g>
          </svg>
        )}
        {tip && <VizTooltip x={tip.x} y={tip.y} rows={tip.rows} />}
      </div>
      <VisuallyHidden>
        <span aria-live="polite">{timeWindow ? `Time window ${windowLabel(timeWindow)}` : ""}</span>
      </VisuallyHidden>

      {message}
    </div>
  );
}
