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
import { reportedWords } from "../../projections/standing";
import {
  countBetween,
  firstAtOrAfter,
  pastLastAtOrBefore,
  projectTimeline,
  type TimelineEvent,
} from "../../projections/timeline";
import { whenText } from "../../projections/when";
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

/** One transfer in a wallet's lane. */
type Tick = { time: number; look: "money" | "reported" | "dust" };

/**
 * The chart's geometry in px: the lane labels' column, room on the right for the axis's last
 * label to sit centred on its tick, the lanes and the axis band under them.
 */
const LABELS = 104;
/** The lane labels sit this far in from the panel's edge, as the header's counts do. */
const INSET = 12;
const PAD = 40;
const LANE = { observations: 28, statements: 24, transfers: 48, runs: 24 } as const;
const AXIS = 24;
/**
 * A panel shorter than this shows the strip: the density with the markers over it, and the axis.
 * The lanes, their names and the counts come with the height (BW-06-39).
 */
export const STRIP_BELOW = 120;
const STRIP = { observations: 14, statements: 14, transfers: 26 } as const;
/** The counts above the chart, and one busy wallet's lane under it. */
const HEADER = 36;
const WALLET = 22;
const WALLETS_MOST = 60;
const WALLET_CHARS = 12;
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
/** The waits' labels sit this far into the transfers lane, above the density's low bars. */
const WAIT_Y = 8;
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

/** The panel's size, measured, and kept up to date as it resizes. */
function useSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const { width, height } = element.getBoundingClientRect();
    setSize({ width, height });
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

const shorten = (label: string) =>
  label.length > WALLET_CHARS ? `${label.slice(0, WALLET_CHARS - 1)}…` : label;

interface MarkersProps {
  kind: "observation" | "statement";
  /** The rail's middle, and how long it is. */
  y: number;
  width: number;
  events: readonly TimelineEvent[];
  place: (time: number) => number;
  labelOf: (id: string) => string;
  isPressed: (id: string) => boolean;
  isActive: (id: string) => boolean;
  onPick: (event: TimelineEvent, keys: Parameters<typeof selectMode>[0]) => void;
  /** The marker under the pointer or in focus; null once it leaves. */
  onPoint: (event: TimelineEvent | null) => void;
}

/**
 * One lane's markers on its rail: a ring for an observation, a square on its corner for a statement,
 * which nobody read from a chain. One Tab stop, and the arrow keys move between them, as a toolbar's do.
 */
function Markers({ kind, y, width, events, place, onPick, onPoint, ...of }: MarkersProps) {
  const [focusAt, setFocusAt] = useState(0);
  const markers = useRef<(SVGGElement | null)[]>([]);
  const onKey = (key: KeyboardEvent<SVGGElement>, at: number, event: TimelineEvent) => {
    if (key.key === "Enter" || key.key === " ") {
      key.preventDefault();
      onPick(event, key);
      return;
    }
    const last = events.length - 1;
    const next = {
      ArrowRight: Math.min(last, at + 1),
      ArrowLeft: Math.max(0, at - 1),
      Home: 0,
      End: last,
    }[key.key];
    if (next === undefined) return;
    key.preventDefault();
    setFocusAt(next);
    markers.current[next]?.focus();
  };
  return (
    <g
      role="toolbar"
      aria-label={kind === "observation" ? "Observations" : "Statements"}
      transform={`translate(0,${y})`}
    >
      <line className={styles.rail} x1={0} x2={width} y1={0} y2={0} />
      {events.map((event, at) => (
        // biome-ignore lint/a11y/useSemanticElements: an SVG marker; SVG has no button
        <g
          key={event.id}
          ref={(element) => {
            markers.current[at] = element;
          }}
          role="button"
          tabIndex={at === focusAt ? 0 : -1}
          aria-label={`${of.labelOf(event.id)}, ${whenText(event.time, !!event.day)}`}
          aria-pressed={of.isPressed(event.id)}
          className={styles.marker}
          data-active={of.isActive(event.id) ? "" : undefined}
          data-testid={kind === "observation" ? "timeline-marker" : "timeline-statement"}
          transform={`translate(${place(event.time)},0)`}
          onClick={(click) => onPick(event, click)}
          onKeyDown={(key) => onKey(key, at, event)}
          onFocus={() => {
            setFocusAt(at);
            onPoint(event);
          }}
          onBlur={() => onPoint(null)}
          onPointerEnter={() => onPoint(event)}
          onPointerLeave={() => onPoint(null)}
        >
          {kind === "observation" ? (
            <circle r={MARKER_R} />
          ) : (
            <path d={`M0 ${-MARKER_R}L${MARKER_R} 0L0 ${MARKER_R}L${-MARKER_R} 0Z`} />
          )}
        </g>
      ))}
    </g>
  );
}

type Tip = { x: number; y: number; rows: { label: string; value: string }[] };

/**
 * The case's events on a time axis, ported from the replay's dock clock (09-visualization): the
 * transfers as a density strip, the observations as the replay's markers, the agent
 * runs as spans, and the replay's clock head at the shared cursor (BW-06-20). A click on the chart
 * moves the clock, so the map follows; a drag brushes the shared time window, which the map, the
 * graph, the Sankey and the heatmap filter to, and the chip above names it and clears it.
 *
 * It reads and writes the shared selection: a marker picked here is picked everywhere and moves the
 * clock to it, as the replay's do, and the selected or hovered wallets' transfers are drawn as
 * ticks over the density.
 *
 * What it shows follows the room it has: a slim strip to move the clock by, then the lanes with
 * their names, then, taller still, a lane for each of the busiest wallets, received above its line
 * and sent below.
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
    const statements: TimelineEvent[] = [];
    const agentRuns: TimelineEvent[] = [];
    for (const event of timeline?.events ?? []) {
      if (event.kind === "transfer") transfers.push(event);
      else if (event.kind === "observation") observations.push(event);
      else if (event.kind === "statement") statements.push(event);
      else agentRuns.push(event);
    }
    return { transfers, observations, statements, agentRuns };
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
  const [rootRef, measured] = useSize();
  const width = measured.width > 0 ? measured.width : FALLBACK_WIDTH;
  const strip = measured.height > 0 && measured.height < STRIP_BELOW;
  const left = strip ? PAD : LABELS;
  const lane = strip ? { ...LANE, ...STRIP } : LANE;
  const plotWidth = Math.max(0, width - left - PAD);
  const scale = useMemo(
    () => (elastic ? clockScale(elastic, plotWidth) : null),
    [elastic, plotWidth],
  );

  const hasRuns = groups.agentRuns.length > 0;
  const showRuns = hasRuns && !strip;
  // A case where nobody has said anything has no lane for it.
  const said = groups.statements.length > 0 ? lane.statements : 0;
  const top = {
    observations: 0,
    statements: lane.observations,
    transfers: lane.observations + said,
  };
  const runsTop = top.transfers + lane.transfers;
  const walletsTop = runsTop + (showRuns ? LANE.runs : 0);
  // The busiest wallets, as many as the panel has room for.
  const room = Math.min(
    WALLETS_MOST,
    Math.max(0, Math.floor((measured.height - HEADER - walletsTop - AXIS) / WALLET)),
  );
  const busiest = useMemo(() => {
    if (room === 0 || !index) return [];
    const lanes = new Map<string, { id: string; received: Tick[]; sent: Tick[] }>();
    for (const { id, time, reported, dust } of groups.transfers) {
      if (!index.graph.hasEdge(id)) continue;
      const { from, to } = index.graph.getEdgeAttributes(id);
      for (const [wallet, side] of [
        [from, "sent"],
        [to, "received"],
      ] as const) {
        let own = lanes.get(wallet);
        if (!own) {
          own = { id: wallet, received: [], sent: [] };
          lanes.set(wallet, own);
        }
        own[side].push({ time, look: dust ? "dust" : reported ? "reported" : "money" });
      }
    }
    // Dust makes no wallet busy.
    const count = (own: { received: Tick[]; sent: Tick[] }) =>
      [...own.received, ...own.sent].filter((tick) => tick.look !== "dust").length;
    return [...lanes.values()]
      .sort((a, b) => count(b) - count(a) || (a.id < b.id ? -1 : 1))
      .slice(0, room);
  }, [groups.transfers, index, room]);
  const plotHeight = walletsTop + busiest.length * WALLET;
  const height = plotHeight + AXIS;

  // Density: transfers per bar, as tall as the busiest bar allows, as the replay draws its clock.
  const density = useMemo(() => {
    if (!elastic || plotWidth <= 0) return { all: "", signed: "" };
    const bins = new Array<number>(Math.max(1, Math.floor(plotWidth / BIN_PX))).fill(0);
    const signed = [...bins];
    for (const event of groups.transfers) {
      const at = Math.min(bins.length - 1, Math.floor(elastic.placeOf(event.time) * bins.length));
      bins[at] = (bins[at] ?? 0) + 1;
      if (!event.reported && !event.dust) signed[at] = (signed[at] ?? 0) + 1;
    }
    const most = Math.max(1, ...bins);
    const step = plotWidth / bins.length;
    const base = lane.transfers - 2;
    const rise = lane.transfers - 6;
    const shape = (counts: readonly number[]) => {
      let path = `M0 ${base}`;
      counts.forEach((count, at) => {
        const y = base - (count / most) * rise;
        path += `L${at * step} ${y}L${(at + 1) * step} ${y}`;
      });
      return `${path}L${plotWidth} ${base}Z`;
    };
    return { all: shape(bins), signed: shape(signed) };
  }, [elastic, plotWidth, groups.transfers, lane.transfers]);

  // The selected or hovered wallets' transfers, as ticks over the density: one path, with at most a
  // tick per half pixel. An element each was 18,000 for the desk's busiest wallet, and a hover
  // stopped the whole app for seconds.
  const marked = useMemo(() => {
    const ids = new Set(selectedIds);
    if (hoveredId) ids.add(hoveredId);
    if (ids.size === 0 || !scale) return "";
    const places = new Set<number>();
    for (const { nodes, time } of groups.transfers) {
      if (nodes.some((node) => ids.has(node))) places.add(Math.round(scale(time) * 2) / 2);
    }
    return [...places].map((x) => `M${x} 6V${lane.transfers - 2}`).join("");
  }, [groups.transfers, selectedIds, hoveredId, scale, lane.transfers]);

  const inWindow = useMemo(() => {
    if (!timeWindow || !timeline) return null;
    const [from, to] = timeWindow;
    const count = (events: readonly TimelineEvent[]) => countBetween(events, from, to);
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
    return onPlot(clientX - ((box?.left ?? 0) + left), plotWidth);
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
    const first = firstAtOrAfter(groups.transfers, from);
    const under = groups.transfers.slice(first, pastLastAtOrBefore(groups.transfers, to));
    const unsigned = under.filter((event) => event.reported).length;
    const bait = under.filter((event) => event.dust).length;
    const box = svg.current?.getBoundingClientRect();
    setTip({
      x: event.clientX - (box?.left ?? 0),
      y: event.clientY - (box?.top ?? 0),
      rows: [
        { label: "Transfers", value: String(under.length) },
        ...(unsigned > 0 ? [{ label: "No signature", value: String(unsigned) }] : []),
        ...(bait > 0 ? [{ label: "Dust", value: String(bait) }] : []),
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

  const labelOf = (id: string) =>
    index?.graph.hasNode(id) ? index.graph.getNodeAttributes(id).label : id;
  // As the replay's markers: picking one selects it and moves the clock to it.
  const pick = (event: TimelineEvent, keys: Parameters<typeof selectMode>[0]) => {
    store.getState().select([event.id], selectMode(keys));
    seek(event.time);
  };
  /** What a statement's note says of who said it; a statement is never shown without that. */
  const saidBy = (id: string) => {
    const node = index?.graph.hasNode(id) ? index.graph.getNodeAttributes(id) : undefined;
    return (node?.kind === "note" && node.statement?.by) || "not stated";
  };
  const markersOf = (kind: "observation" | "statement") => {
    const y = kind === "observation" ? top.observations : top.statements;
    const height = kind === "observation" ? lane.observations : lane.statements;
    return {
      kind,
      y: y + height / 2,
      width: plotWidth,
      events: kind === "observation" ? groups.observations : groups.statements,
      place: (time: number) => scale?.(time) ?? 0,
      labelOf,
      isPressed: (id: string) => selected.has(id),
      isActive: (id: string) => selected.has(id) || hoveredId === id,
      onPick: pick,
      onPoint: (event: TimelineEvent | null) => {
        store.getState().hover(event?.id ?? null);
        if (!event) return setTip(null);
        setTip({
          x: left + (scale?.(event.time) ?? 0),
          y: y + height,
          rows: [
            kind === "observation"
              ? { label: "Observation", value: labelOf(event.id) }
              : { label: "Public statement", value: labelOf(event.id) },
            ...(kind === "statement" ? [{ label: "Said by", value: saidBy(event.id) }] : []),
            { label: "Time", value: whenText(event.time, !!event.day) },
          ],
        });
      },
    };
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
  const dust = useMemo(
    () => groups.transfers.filter((event) => event.dust).length,
    [groups.transfers],
  );
  const reported = useMemo(
    () => groups.transfers.filter((event) => event.reported).length,
    [groups.transfers],
  );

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
      ref={rootRef}
    >
      {status === "default" && (!strip || timeWindow) && (
        <div className={styles.header} data-strip={strip ? "" : undefined}>
          <p className={styles.counts} hidden={strip}>
            {plural(groups.transfers.length, "transfer")} ·{" "}
            {plural(groups.observations.length, "observation")}
            {said > 0 && ` · ${plural(groups.statements.length, "statement")}`}
            {hasRuns && ` · ${plural(groups.agentRuns.length, "agent run")}`}
            {undated > 0 && ` · ${undated} undated`}
            {reported > 0 && ` · ${reportedWords(reported)}`}
            {dust > 0 && ` · ${dust} dust`}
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

      <div className={styles.plot} hidden={status !== "default"}>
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
            <g className={styles.laneLabels} display={strip ? "none" : undefined}>
              <text x={INSET} y={top.observations + LANE.observations / 2}>
                Observations
              </text>
              {said > 0 && (
                <text x={INSET} y={top.statements + LANE.statements / 2}>
                  Statements
                </text>
              )}
              <text x={INSET} y={top.transfers + LANE.transfers / 2}>
                Transfers
              </text>
              {showRuns && (
                <text x={INSET} y={runsTop + LANE.runs / 2}>
                  Agent runs
                </text>
              )}
              {busiest.map(({ id, received, sent }, at) => (
                // biome-ignore lint/a11y/useSemanticElements: an SVG label; SVG has no button
                <text
                  key={id}
                  x={INSET}
                  y={walletsTop + (at + 0.5) * WALLET}
                  role="button"
                  tabIndex={0}
                  className={styles.wallet}
                  aria-pressed={selected.has(id)}
                  data-testid="timeline-wallet"
                  aria-label={`${labelOf(id)}, received ${received.length}, sent ${sent.length}`}
                  onClick={(click) => store.getState().select([id], selectMode(click))}
                  onKeyDown={(key) => {
                    if (key.key !== "Enter" && key.key !== " ") return;
                    key.preventDefault();
                    store.getState().select([id], selectMode(key));
                  }}
                >
                  {shorten(labelOf(id))}
                </text>
              ))}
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

            <g transform={`translate(${left},0)`}>
              {waits.map((wait) => (
                <g key={wait.start} data-testid="timeline-break">
                  <rect
                    x={wait.x}
                    width={wait.span}
                    y={0}
                    height={plotHeight}
                    fill={`url(#${hatch})`}
                  />
                  {wait.named && !strip && (
                    <text
                      className={styles.wait}
                      x={wait.x + wait.span / 2}
                      y={top.transfers + WAIT_Y}
                    >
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
                  y1={lane.transfers - 2}
                  y2={lane.transfers - 2}
                />
                {/* All of them faintly, and over them the ones that name their transaction. */}
                {reported + dust > 0 && (
                  <path
                    className={`${styles.density} ${styles.reported}`}
                    data-testid="timeline-reported"
                    d={density.all}
                  />
                )}
                <path
                  className={styles.density}
                  data-testid="timeline-density"
                  d={density.signed}
                />
                {marked && (
                  <path
                    fill="none"
                    className={styles.tick}
                    data-testid="timeline-mark"
                    d={marked}
                  />
                )}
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
                            x: left + x,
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

              {busiest.map(({ id, received, sent }, at) => {
                const middle = (at + 0.5) * WALLET;
                const ticks = (all: readonly Tick[], to: number, only: Tick["look"]) => {
                  const seen = new Set(
                    all.flatMap((tick) =>
                      tick.look === only ? [Math.round(scale(tick.time))] : [],
                    ),
                  );
                  return [...seen].map((x) => `M${x} ${middle}V${to}`).join("");
                };
                return (
                  <g key={id} transform={`translate(0,${walletsTop})`}>
                    <line className={styles.own} x1={0} x2={plotWidth} y1={middle} y2={middle} />
                    {reported > 0 && (
                      <g className={styles.reported}>
                        <path
                          className={styles.received}
                          d={ticks(received, middle - 8, "reported")}
                        />
                        <path className={styles.sent} d={ticks(sent, middle + 8, "reported")} />
                      </g>
                    )}
                    {dust > 0 && (
                      <path
                        className={styles.dust}
                        data-testid="timeline-dust"
                        d={ticks(received, middle - 4, "dust") + ticks(sent, middle + 4, "dust")}
                      />
                    )}
                    <path className={styles.received} d={ticks(received, middle - 8, "money")} />
                    <path className={styles.sent} d={ticks(sent, middle + 8, "money")} />
                  </g>
                );
              })}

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

              <Markers {...markersOf("observation")} />
              {said > 0 && <Markers {...markersOf("statement")} />}
            </g>

            <g transform={`translate(${left},${plotHeight})`}>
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
