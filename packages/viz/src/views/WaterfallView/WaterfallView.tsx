import {
  AGENT_RUN_RESULT_WORDS,
  type AgentRun,
  type AgentRunResult,
  costUnits,
  tookWords,
} from "@burn/case-model";
import { Amount, Badge, type BadgeProps, VisuallyHidden } from "@burn/ui";
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
// The keyboard module alone: the part's index would bring sigma into a view that draws none.
import { selectMode } from "../../parts/SigmaStage/keyboard";
import { VizAxis } from "../../parts/VizAxis";
import { VizTooltip } from "../../parts/VizTooltip";
import { type CaseClock, clockScale, createCaseClock } from "../../projections/clock";
import {
  type SelectionStore,
  selection as sessionSelection,
  useSelection,
} from "../../store/selection";
import { callNode, callsBetween, rollup } from "./rollup";
import styles from "./WaterfallView.module.css";

export type WaterfallViewProps = {
  /** The case's agent calls, from `agent-runs.jsonl` (ADR-021); null while the case loads. */
  runs: readonly AgentRun[] | null;
  /** Why the case couldn't be read. Shown instead of the calls. */
  error?: string | null;
  /** The selection every view shares, with the time window; the session's store by default. */
  store?: SelectionStore;
  className?: string;
};

/** The chart's geometry in px: a call's row, the columns each side of its bar, and the axis. */
const ROW = 22;
const TOOL = 152;
const COST = 152;
/** With less than this between those two columns the results don't fit there, and get a line of their own. */
const SUMS = 560;
const AXIS = 24;
/** A call too short to see is still a call. */
const BAR_LEAST = 3;
/** Rows drawn past each edge, so a fast scroll shows no hole. */
const SPARE = 6;
/** The room a Mono character of `--text-xs` takes, and the gap beside a bar. */
const CHAR = 7;
const GAP = 6;
/** What the view assumes until it has measured itself. */
const FALLBACK = { width: 640, height: 480 };
/** The readout's widest and tallest, so it stays inside the view. */
const TIP = { width: 252, height: 150 };

export const RESULT_TONE: Readonly<Record<AgentRunResult, NonNullable<BadgeProps["tone"]>>> = {
  ok: "success",
  cached: "success",
  error: "danger",
  timeout: "danger",
  refused: "neutral",
};

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const count = (n: number) => n.toLocaleString("en-US");
const second = (time: number) =>
  `${new Date(time).toISOString().slice(0, 19).replace("T", " ")} UTC`;

/** Credits as `12.25 credits`: the whole number, whatever its decimals. */
export function Credits({ value }: { value: number }) {
  return <Amount {...costUnits(value)} unit="credits" />;
}

/** The value at a place between two rows, so what a scroll moves moves smoothly. */
function between(values: Float64Array, at: number): number {
  const place = clamp(at, 0, values.length - 1);
  const low = values[Math.floor(place)] ?? 0;
  const high = values[Math.ceil(place)] ?? low;
  return low + (high - low) * (place - Math.floor(place));
}

/** The part of a clock from one place to another, as a clock of its own. */
function part(clock: CaseClock, from: number, to: number): CaseClock {
  const span = Math.max(to - from, 1e-6);
  const timeAt = (place: number) => clock.timeAt(from + place * span);
  return {
    domain: [timeAt(0), timeAt(1)],
    breaks: clock.breaks
      .map((wait) => ({ ...wait, from: (wait.from - from) / span, to: (wait.to - from) / span }))
      .filter((wait) => wait.to > 0 && wait.from < 1)
      .map((wait) => ({ ...wait, from: Math.max(0, wait.from), to: Math.min(1, wait.to) })),
    placeOf: (time) => (clock.placeOf(time) - from) / span,
    timeAt,
  };
}

/** The calls in order, their clock, and where on it each starts and the last so far ends. */
function plan(runs: readonly AgentRun[], window: readonly [number, number] | null) {
  const calls = callsBetween(runs, window).map((call) => ({
    call,
    start: Date.parse(call.start),
    end: Date.parse(call.end),
  }));
  const times = calls.flatMap(({ start, end }) => [start, end]);
  let clock = createCaseClock(times);
  if (clock && clock.domain[0] === clock.domain[1]) {
    // One instant still needs a span to stand on.
    const [lone] = clock.domain;
    clock = createCaseClock([lone - 1000, lone, lone + 1000]);
  }
  const starts = new Float64Array(calls.length);
  const ends = new Float64Array(calls.length);
  calls.forEach(({ start, end }, at) => {
    starts[at] = clock?.placeOf(start) ?? 0;
    ends[at] = Math.max(ends[at - 1] ?? 0, clock?.placeOf(end) ?? 0);
  });
  return { calls, clock, starts, ends };
}

type Tip = { x: number; y: number; at: number };

/**
 * One row per agent or API call, in the order they started: its tool, a bar from its start to its
 * end coloured by its result, and what it cost; then a row that adds them up (09-visualization).
 *
 * The axis spans the calls on screen, so a call of seconds in a log of weeks still has a length, and
 * it moves with the scroll. It is the timeline's elastic clock: a long wait folds and is named. The
 * timeline's lane shows the whole log, and its time window narrows this view.
 */
export function WaterfallView({
  runs,
  error = null,
  store = sessionSelection,
  className,
}: WaterfallViewProps) {
  const selectedIds = useSelection((state) => state.selectedIds, store);
  const timeWindow = useSelection((state) => state.timeWindow, store);
  const { calls, clock, starts, ends } = useMemo(
    () => plan(error === null && runs ? runs : [], timeWindow),
    [runs, error, timeWindow],
  );
  const sums = useMemo(() => rollup(calls.map(({ call }) => call)), [calls]);
  const places = useMemo(() => new Map(calls.map(({ call }, at) => [callNode(call), at])), [calls]);

  const scroller = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(FALLBACK);
  const [top, setTop] = useState(0);
  const listed = clock !== null;
  useEffect(() => {
    const element = scroller.current;
    if (!element || !listed) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element;
      if (width > 0 && height > 0) setSize({ width, height });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [listed]);

  const deepest = Math.max(0, calls.length * ROW - size.height);
  const at = Math.min(top, deepest);
  const plot = Math.max(0, size.width - TOOL - COST);
  const seen = useMemo(() => {
    if (!clock) return null;
    const from = between(starts, at / ROW);
    const to = between(ends, (at + size.height) / ROW - 1);
    return part(clock, from, to);
  }, [clock, starts, ends, at, size.height]);
  const scale = useMemo(() => (seen ? clockScale(seen, plot) : null), [seen, plot]);

  /** Moves a row into view, and no further than it has to. */
  const reveal = (row: number) => {
    const element = scroller.current;
    if (!element) return;
    const now = element.scrollTop;
    const next = clamp(now, (row + 1) * ROW - size.height, row * ROW);
    if (next === now) return;
    element.scrollTop = next;
    setTop(next);
  };

  // A call picked in another view comes into view here.
  const picked = selectedIds.map((id) => places.get(id)).filter((row) => row !== undefined);
  const last = picked.at(-1);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new pick moves the rows, never a resize.
  useEffect(() => {
    if (last === undefined) return;
    setFocusAt(last);
    reveal(last);
  }, [last]);

  // The pane that opens for a pick can take room from the rows. The one picked stays in sight if it
  // was, and rows scrolled to somewhere else stay where they are.
  const had = useRef(size.height);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only the room for the rows changes here.
  useEffect(() => {
    const before = had.current;
    had.current = size.height;
    if (last === undefined || size.height >= before) return;
    const now = scroller.current?.scrollTop ?? 0;
    if (last * ROW < now + before && (last + 1) * ROW > now) reveal(last);
  }, [size.height]);

  // One Tab stop; the arrow keys move between the calls. The row it stands on stays drawn, so a
  // scroll never takes the focus away.
  const [focusAt, setFocusAt] = useState(0);
  const stop = clamp(focusAt, 0, Math.max(0, calls.length - 1));
  const moving = useRef(false);
  useLayoutEffect(() => {
    if (!moving.current) return;
    moving.current = false;
    scroller.current?.querySelector<HTMLElement>(`[data-row="${stop}"]`)?.focus();
  }, [stop]);
  const onKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const page = Math.max(1, Math.floor(size.height / ROW) - 1);
    const next = {
      ArrowDown: stop + 1,
      ArrowUp: stop - 1,
      PageDown: stop + page,
      PageUp: stop - page,
      Home: 0,
      End: calls.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const row = clamp(next, 0, calls.length - 1);
    if (row === stop) return;
    moving.current = true;
    setTip(null);
    setFocusAt(row);
    reveal(row);
  };

  const [tip, setTip] = useState<Tip | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const point = (event: PointerEvent, row: number) => {
    const box = root.current?.getBoundingClientRect();
    const x = event.clientX - (box?.left ?? 0);
    const y = event.clientY - (box?.top ?? 0);
    setTip({
      x: Math.max(0, Math.min(x, (box?.width ?? 0) - TIP.width)),
      y: y + TIP.height > (box?.height ?? 0) ? Math.max(0, y - TIP.height) : y,
      at: row,
    });
  };

  let status: "loading" | "error" | "empty" | "default" = "default";
  let message: ReactNode = null;
  if (error !== null) {
    status = "error";
    message = (
      <p className={styles.message} role="alert">
        The case couldn't be read: {error}
      </p>
    );
  } else if (runs === null) {
    status = "loading";
    message = <p className={styles.message}>Loading the case…</p>;
  } else if (!listed) {
    status = "empty";
    message = (
      <p className={styles.message}>
        {runs.length === 0
          ? "No agent has worked on this case yet."
          : "No agent call in this time window."}
      </p>
    );
  }

  const first = Math.max(0, Math.floor(at / ROW) - SPARE);
  const past = Math.min(calls.length, Math.ceil((at + size.height) / ROW) + SPARE);
  const drawn = Array.from({ length: Math.max(0, past - first) }, (_, row) => first + row);
  if (calls.length > 0 && (stop < first || stop >= past)) drawn.push(stop);
  const selected = new Set(picked);
  const hovered = tip && calls[tip.at];
  const { total } = sums;

  return (
    // A group, not a landmark: a layout can hold several waterfalls, and the panel names the view.
    // biome-ignore lint/a11y/useSemanticElements: a view, not a form fieldset
    <div
      ref={root}
      role="group"
      className={[styles.root, className].filter(Boolean).join(" ")}
      aria-label="Agent calls"
      aria-busy={status === "loading"}
      data-state={status}
      data-testid="waterfall-view"
      style={{ "--tool": `${TOOL}px`, "--cost": `${COST}px`, "--row": `${ROW}px` } as CSSProperties}
    >
      {message}
      {seen && scale && (
        <>
          <svg
            className={styles.axis}
            width={size.width}
            height={AXIS}
            aria-hidden="true"
            data-testid="waterfall-axis"
          >
            <g transform={`translate(${TOOL},${AXIS - 1})`}>
              <VizAxis scale={scale} orientation="top" />
              {seen.breaks.map((wait) => {
                const span = (wait.to - wait.from) * plot;
                if (span < wait.label.length * CHAR + GAP) return null;
                return (
                  <text
                    key={wait.start}
                    className={styles.wait}
                    x={wait.from * plot + span / 2}
                    y={-7}
                  >
                    {wait.label}
                  </text>
                );
              })}
            </g>
          </svg>
          <div
            ref={scroller}
            className={styles.scroll}
            data-testid="waterfall-rows"
            onScroll={(event) => {
              setTop(event.currentTarget.scrollTop);
              setTip(null);
            }}
          >
            <ul className={styles.rows} style={{ blockSize: calls.length * ROW }}>
              {seen.breaks.map((wait) => (
                <li
                  key={wait.start}
                  aria-hidden="true"
                  className={styles.fold}
                  style={{
                    insetInlineStart: TOOL + wait.from * plot,
                    inlineSize: (wait.to - wait.from) * plot,
                  }}
                />
              ))}
              {drawn.map((row) => {
                const { call, start, end } = calls[row] as (typeof calls)[number];
                const from = scale(start);
                const width = Math.max(BAR_LEAST, scale(end) - from);
                // An instant at the very end stands inside the edge, not past it.
                const x = scale(end) <= plot ? Math.min(from, plot - width) : from;
                const took = tookWords(end - start);
                const said = AGENT_RUN_RESULT_WORDS[call.result];
                const note = call.result === "ok" ? took : `${took} · ${said}`;
                const room = note.length * CHAR + GAP;
                const before = x + width + room > plot;
                const noted = !before || x > room;
                return (
                  <li
                    key={call.id}
                    aria-setsize={calls.length}
                    aria-posinset={row + 1}
                    className={styles.item}
                    data-first={row > 0 && calls[row - 1]?.call.run !== call.run ? "" : undefined}
                    style={{ insetBlockStart: row * ROW }}
                  >
                    <button
                      type="button"
                      className={styles.row}
                      data-row={row}
                      data-result={call.result}
                      data-testid="waterfall-call"
                      tabIndex={row === stop ? 0 : -1}
                      aria-pressed={selected.has(row)}
                      onClick={(event) => {
                        setFocusAt(row);
                        store.getState().select([callNode(call)], selectMode(event));
                      }}
                      onKeyDown={onKey}
                      onPointerMove={(event) => point(event, row)}
                      onPointerLeave={() => setTip(null)}
                    >
                      <span className={styles.tool}>{call.tool}</span>
                      {/* What the columns and the axis say to the eye, so the row's name is its text. */}
                      <VisuallyHidden>
                        {call.result === "ok" ? `, ${said}, ` : ", "}
                        {!noted && note}
                      </VisuallyHidden>
                      <span className={styles.plot}>
                        <span
                          className={styles.bar}
                          data-testid="waterfall-bar"
                          style={{ insetInlineStart: x, inlineSize: width }}
                        />
                        {noted && (
                          <span
                            className={styles.note}
                            style={{ insetInlineStart: before ? x - room : x + width + GAP }}
                          >
                            {note}
                          </span>
                        )}
                      </span>
                      <VisuallyHidden>, </VisuallyHidden>
                      <span className={styles.cost}>
                        {call.cost.credits > 0 ? (
                          <Credits value={call.cost.credits} />
                        ) : (
                          <>
                            <span aria-hidden="true">–</span>
                            <VisuallyHidden>no credits</VisuallyHidden>
                          </>
                        )}
                      </span>
                      <VisuallyHidden>{`, ${second(start)}`}</VisuallyHidden>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          <div
            className={styles.totals}
            data-lines={plot < SUMS ? 2 : 1}
            data-testid="waterfall-totals"
          >
            <span className={styles.tool}>
              {timeWindow && runs && calls.length < runs.length
                ? `${count(total.calls)} of ${count(runs.length)} calls`
                : `${count(total.calls)} ${total.calls === 1 ? "call" : "calls"}`}
            </span>
            <span className={styles.sums}>
              {sums.byResult.map((row) => (
                <Badge key={row.key} tone={RESULT_TONE[row.key]}>
                  {AGENT_RUN_RESULT_WORDS[row.key]} {count(row.calls)}
                </Badge>
              ))}
            </span>
            <span className={styles.spent}>
              <span>{tookWords(total.time)}</span>
              {total.usd > 0 && (
                <span>
                  <Amount {...costUnits(total.usd, 2)} unit="USD" />
                  {total.unpriced > 0 && `, and ${count(total.unpriced)} with no price`}
                </span>
              )}
            </span>
            <span className={styles.cost}>
              <Credits value={total.credits} />
            </span>
          </div>
        </>
      )}
      {tip && hovered && (
        <VizTooltip
          x={Math.max(0, Math.min(tip.x, size.width - TIP.width))}
          y={tip.y}
          rows={[
            { label: "Tool", value: hovered.call.tool },
            { label: "Result", value: AGENT_RUN_RESULT_WORDS[hovered.call.result] },
            { label: "Started", value: second(hovered.start) },
            { label: "Took", value: tookWords(hovered.end - hovered.start) },
            { label: "Cost", value: <Credits value={hovered.call.cost.credits} /> },
            { label: "Run", value: hovered.call.run },
          ]}
        />
      )}
    </div>
  );
}
