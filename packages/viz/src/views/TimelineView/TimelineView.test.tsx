// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { AgentRun, buildIndex, type CaseFile, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { TooltipProvider } from "@burn/ui";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { promoterCase } from "../../../test/promoter-case";
import { type ClockBreak, createCaseClock } from "../../projections/clock";
import { projectTimeline, type TimelineEvent } from "../../projections/timeline";
import { createSelectionStore, type SelectionStore, selection } from "../../store/selection";
import { pickLanes, walletLanes } from "./lanes";
import { TimelineView, type TimelineViewProps, windowLabel } from "./TimelineView";

let index: CaseIndex;
let bare: CaseIndex;
let slice: CaseFile[];
let runs: AgentRun[];

beforeAll(async () => {
  // A readable slice of the launch desk: every 200th transfer and the transfers of the desk's
  // transaction notes, which place its observations, with those notes and the first three runs.
  const files = await generateLaunchDesk(1);
  const transfers = files.find((file) => file.path === "data/derived/transfers.csv");
  if (!transfers) throw new Error("the launch desk has no transfers");
  const notes = files.filter(
    (file) =>
      file.path === "00_CASE.md" ||
      file.path.startsWith("entities/transactions/") ||
      file.path.startsWith("observations/"),
  );
  const signatures = notes.flatMap(
    (file) => /^signature: "?([1-9A-HJ-NP-Za-km-z]+)"?$/m.exec(file.content)?.[1] ?? [],
  );
  const [header, ...rows] = transfers.content.trim().split("\n");
  const picked = rows.filter(
    (row, at) => at % 200 === 0 || signatures.some((signature) => row.startsWith(signature)),
  );
  slice = [{ ...transfers, content: `${[header, ...picked].join("\n")}\n` }, ...notes];
  index = buildIndex(slice);
  bare = buildIndex(files.filter((file) => file.path === "00_CASE.md"));
  const jsonl = files.find((file) => file.path === "agent-runs.jsonl")?.content ?? "";
  runs = jsonl
    .trim()
    .split("\n")
    .slice(0, 3)
    .map((line) => AgentRun.parse(JSON.parse(line)));
}, 60_000);

afterEach(() => {
  cleanup();
  act(() => selection.getState().reset());
});

function setup(
  props: Partial<TimelineViewProps> = {},
  store: SelectionStore = createSelectionStore(),
) {
  render(
    <TooltipProvider>
      <TimelineView index={index} store={store} {...props} />
    </TooltipProvider>,
  );
  return store;
}

// jsdom measures nothing, so the chart is the fallback 640px: 104px of lane labels, then a 496px
// plot and 40px for the axis's last label. A pointer's clientX is its x in the plot plus 104.
const LABELS = 104;
const PLOT = 496;
const timeline = (withRuns: readonly AgentRun[] = []) => projectTimeline(index, withRuns).current;
const domainOf = (events: readonly TimelineEvent[]) => {
  const first = events[0] as TimelineEvent;
  return [first.time, Math.max(...events.map((event) => event.end ?? event.time))] as const;
};
/** The elastic clock over the case's events, which the chart places time by (BW-06-26). */
const elastic = (of: CaseIndex = index) => {
  const made = createCaseClock(projectTimeline(of).current.events.map((event) => event.time));
  if (!made) throw new Error("the case has dated events");
  return made;
};
const timeAt = (x: number) => elastic().timeAt(x / PLOT);
const clock = () => screen.getByRole("slider", { name: "Case clock" });
const head = () => screen.getByTestId("timeline-head");

describe("TimelineView", () => {
  describe("states", () => {
    it("shows loading while the case loads", () => {
      setup({ index: null });
      const root = screen.getByTestId("timeline-view");
      expect(root).toHaveAttribute("data-state", "loading");
      expect(root).toHaveAttribute("aria-busy", "true");
      expect(screen.getByText("Loading the case…")).toBeInTheDocument();
      expect(screen.queryByTestId("timeline-chart")).not.toBeInTheDocument();
    });

    it("shows why the case couldn't be read, instead of the chart", () => {
      setup({ error: "data/derived/transfers.csv: row 12 has 7 cells" });
      expect(screen.getByTestId("timeline-view")).toHaveAttribute("data-state", "error");
      expect(screen.getByRole("alert")).toHaveTextContent(
        "The case couldn't be read: data/derived/transfers.csv: row 12 has 7 cells",
      );
      expect(screen.queryByTestId("timeline-chart")).not.toBeInTheDocument();
    });

    it("says so when the case has no dated events", () => {
      setup({ index: bare });
      expect(screen.getByTestId("timeline-view")).toHaveAttribute("data-state", "empty");
      expect(screen.getByText("This case has no dated events yet.")).toBeInTheDocument();
    });

    it("names an observation's day alone when the case gives no time", () => {
      const [from, to, tx] = ["B".repeat(43), "C".repeat(43), "5".repeat(87)];
      const days = buildIndex([
        {
          path: "transfers.csv",
          content: `signature,block_time,source,target,lamports\n${tx},2026-06-01,${from},${to},5`,
        },
        {
          path: "observations/OBS-001.md",
          content: `---\ntype: observation\nid: OBS-001\nstatus: verified\n---\n[[${tx}]]\n`,
        },
      ]);
      setup({ index: days });
      expect(screen.getByTestId("timeline-marker")).toHaveAccessibleName(
        /2026-06-01, no time given$/,
      );
    });

    it("counts the transfers no signature backs, and draws them fainter", () => {
      setup({ index: buildIndex(promoterCase(true).files) });
      expect(screen.getByText(/117 transfers.*25 transfers reported, no signature/)).toBeVisible();
      const shape = (id: string) => screen.getByTestId(id).getAttribute("d");
      expect(shape("timeline-reported")).not.toBe(shape("timeline-density"));
      cleanup();
      setup();
      expect(screen.queryByTestId("timeline-reported")).not.toBeInTheDocument();
      expect(screen.queryByText(/no signature/)).not.toBeInTheDocument();
    });

    it("counts the transfers, observations and undated events, and draws the density", () => {
      setup();
      const { events, undated } = timeline();
      const count = (kind: TimelineEvent["kind"]) =>
        events.filter((event) => event.kind === kind).length;
      expect(screen.getByTestId("timeline-view")).toHaveAttribute("data-state", "default");
      expect(
        screen.getByText(
          `${count("transfer")} transfers · ${count("observation")} observations · ${undated.length} undated`,
        ),
      ).toBeInTheDocument();
      expect(screen.getByTestId("timeline-density").getAttribute("d")).toMatch(/^M[\d.]+ 41V/);
      expect(screen.getAllByTestId("timeline-marker")).toHaveLength(count("observation"));
    });

    it("takes a class for its panel", () => {
      setup({ className: "panel" });
      expect(screen.getByTestId("timeline-view")).toHaveClass("panel");
    });
  });

  describe("the room it has", () => {
    const sized = (height: number) =>
      vi
        .spyOn(HTMLElement.prototype, "getBoundingClientRect")
        .mockReturnValue({ width: 900, height, left: 0, top: 0 } as DOMRect);
    afterEach(() => vi.restoreAllMocks());

    it("is a strip in a slim panel: the density, the markers and the clock, and no names", () => {
      sized(66);
      setup({ runs });
      expect(screen.getByTestId("timeline-density").getAttribute("d")).toMatch(/^M[\d.]+ 23V/);
      expect(screen.getAllByTestId("timeline-marker").length).toBeGreaterThan(0);
      expect(clock()).toBeInTheDocument();
      expect(screen.queryByTestId("timeline-run")).not.toBeInTheDocument();
      expect(screen.queryByTestId("timeline-wallet")).not.toBeInTheDocument();
      expect(
        Number(screen.getByTestId("timeline-chart").getAttribute("height")),
      ).toBeLessThanOrEqual(66);
    });

    it("keeps its dates in sight when the case has statements too, on the observations' rail", () => {
      sized(66);
      const [row] = timeline().events.filter((event) => event.kind === "transfer");
      const said = {
        path: "notes/STM-001.md",
        content: `---\nid: STM-001\ntype: statement\nauthor: A made-up speaker\ntimestamp: ${new Date(row?.time ?? 0).toISOString()}\n---\n# Said\n`,
      };
      setup({ index: buildIndex([...slice, said]) });
      const rail = (id: string) => screen.getAllByTestId(id)[0]?.parentElement;
      expect(rail("timeline-statement")).toHaveAttribute(
        "transform",
        rail("timeline-marker")?.getAttribute("transform"),
      );
      expect(
        Number(screen.getByTestId("timeline-chart").getAttribute("height")),
      ).toBeLessThanOrEqual(66);
    });

    it("gives the busiest wallets a line each once there is room, in the order they appear", () => {
      sized(400);
      const store = setup();
      const lanes = screen.getAllByTestId("timeline-wallet");
      expect(lanes.length).toBeGreaterThan(3);
      const transfers = timeline().events.filter((event) => event.kind === "transfer");
      const all = walletLanes(index, transfers);
      const busiest = pickLanes(all, lanes.length, new Set());
      expect(lanes.map((lane) => lane.getAttribute("aria-label"))).toEqual(
        busiest.map(({ id, received, sent }) =>
          expect.stringContaining(
            `${index.graph.getNodeAttributes(id).label}, received ${received}, sent ${sent}, `,
          ),
        ),
      );
      expect(
        screen.getByText(new RegExp(`${lanes.length} of ${all.length} wallets`)),
      ).toBeVisible();
      fireEvent.click(lanes[0] as Element);
      expect(store.getState().selectedIds).toHaveLength(1);
      expect(lanes[0]).toHaveAttribute("aria-pressed", "true");
      expect(
        Number(screen.getByTestId("timeline-chart").getAttribute("height")),
      ).toBeLessThanOrEqual(400 - 36);
    });

    it("gives the colours of money only to the wallet picked or pointed at", () => {
      sized(400);
      const store = setup();
      const lit = () =>
        screen.getAllByTestId("timeline-lane").map((lane) => lane.hasAttribute("data-lit"));
      const names = screen.getAllByTestId("timeline-wallet");
      expect(lit()).not.toContain(true);
      fireEvent.pointerEnter(names[1] as Element);
      expect(lit().indexOf(true)).toBe(1);
      fireEvent.pointerLeave(names[1] as Element);
      expect(lit()).not.toContain(true);
      fireEvent.click(names[2] as Element);
      expect(lit().filter(Boolean)).toHaveLength(1);
      expect(store.getState().hoveredId).toBeNull();
    });

    it("says what a wallet moved under the pointer, and its first and last time where it moved nothing", () => {
      sized(400);
      setup();
      const observed = 28;
      const first = observed + 44 + 13;
      fireEvent.pointerMove(clock(), { clientX: 104 + 1, clientY: first });
      const tip = () => screen.getByTestId("viz-tooltip");
      expect(tip()).toHaveTextContent("Wallet");
      fireEvent.pointerMove(clock(), { clientX: 104 + 754, clientY: first });
      expect(tip()).toHaveTextContent(/Wallet.*(Largest|First seen)/);
      fireEvent.pointerLeave(clock());
      expect(screen.queryByTestId("viz-tooltip")).toBeNull();
    });

    it("links a wallet to whoever paid it first, when both are shown", () => {
      sized(700);
      setup({ index: buildIndex(promoterCase().files) });
      expect(screen.getAllByTestId("timeline-funded").length).toBeGreaterThan(0);
      // Nobody has observed anything in it, so there is no lane for that.
      expect(screen.queryByText("Observations")).toBeNull();
      expect(screen.queryByText(/observation/)).toBeNull();
    });
  });

  describe("agent runs", () => {
    it("draws no runs lane without runs", () => {
      setup();
      expect(screen.queryByText("Agent runs")).not.toBeInTheDocument();
      expect(screen.queryAllByTestId("timeline-run")).toHaveLength(0);
    });

    it("draws each run as a span, with its tool and result on hover", () => {
      setup({ runs });
      expect(screen.getByText("Agent runs")).toBeInTheDocument();
      expect(screen.getByText(/· 3 agent runs/)).toBeInTheDocument();
      const spans = screen.getAllByTestId("timeline-run");
      expect(spans).toHaveLength(3);
      expect(spans[0]).toHaveAttribute("data-result", runs[0]?.result);
      fireEvent.pointerEnter(spans[0] as Element);
      const tip = screen.getByTestId("viz-tooltip");
      expect(tip).toHaveTextContent(runs[0]?.tool as string);
      expect(tip).toHaveTextContent("Done");
      fireEvent.pointerLeave(spans[0] as Element);
      expect(screen.queryByTestId("viz-tooltip")).not.toBeInTheDocument();
    });
  });

  describe("the clock", () => {
    it("shows the head at the end of the case while the clock is unset", () => {
      setup();
      expect(head()).toHaveAttribute("transform", `translate(${PLOT},0)`);
      const [, end] = domainOf(timeline().events);
      expect(clock()).toHaveAttribute("aria-valuenow", String(end));
    });

    it("follows the shared clock when another view moves it", () => {
      const store = setup();
      const domain = domainOf(timeline().events);
      act(() => store.getState().setCursor(timeAt(PLOT / 2)));
      const [, x] = /translate\((.+),0\)/.exec(head().getAttribute("transform") ?? "") ?? [];
      expect(Number(x)).toBeCloseTo(PLOT / 2, 1);
      // A time before the case holds the head at its start.
      act(() => store.getState().setCursor(domain[0] - 1_000_000));
      expect(head()).toHaveAttribute("transform", "translate(0,0)");
    });

    it("moves the shared clock where a click lands", () => {
      const store = setup();
      fireEvent.pointerDown(clock(), { clientX: LABELS + 131, button: 0, pointerId: 1 });
      fireEvent.pointerUp(clock(), { clientX: LABELS + 132, button: 0, pointerId: 1 });
      expect(store.getState().cursor).toBeCloseTo(timeAt(131), -3);
      expect(store.getState().timeWindow).toBeNull();
    });

    it("steps by keyboard: the arrows, Shift, Home and End", () => {
      const store = setup();
      const [start, end] = domainOf(timeline().events);
      const { timeAt: at } = elastic();
      clock().focus();
      fireEvent.keyDown(clock(), { key: "ArrowRight" });
      expect(store.getState().cursor).toBe(end);
      fireEvent.keyDown(clock(), { key: "Home" });
      expect(store.getState().cursor).toBe(start);
      fireEvent.keyDown(clock(), { key: "ArrowRight" });
      expect(store.getState().cursor).toBeCloseTo(at(0.01), -2);
      fireEvent.keyDown(clock(), { key: "ArrowRight", shiftKey: true });
      expect(store.getState().cursor).toBeCloseTo(at(0.11), -2);
      fireEvent.keyDown(clock(), { key: "PageDown" });
      expect(store.getState().cursor).toBeCloseTo(at(0.01), -2);
      fireEvent.keyDown(clock(), { key: "End" });
      expect(store.getState().cursor).toBe(end);
      expect(clock()).toHaveAttribute("aria-valuetext", expect.stringMatching(/ UTC\./));
    });
  });

  describe("a folded wait", () => {
    // Bursts of seconds between a wait of two days and one of hours.
    const bursts = buildIndex(promoterCase().files);

    it("is left out of a case that trades steadily", () => {
      setup();
      expect(screen.queryByTestId("timeline-break")).not.toBeInTheDocument();
    });

    it("is hatched across the lanes, and names its length where there is room", () => {
      setup({ index: bursts });
      const { breaks } = elastic(bursts);
      expect(breaks.map((wait) => wait.label)).toEqual(["2d", "6h 44m"]);
      const bands = screen.getAllByTestId("timeline-break");
      expect(bands).toHaveLength(breaks.length);
      const named = bands.map((band) => band.textContent).filter(Boolean);
      const labels = breaks.map((wait) => wait.label);
      for (const label of named) expect(labels).toContain(label);
    });

    it("brushes across it to the real times at its ends", () => {
      const store = setup({ index: bursts });
      const [, wait] = elastic(bursts).breaks as [ClockBreak, ClockBreak];
      const from = LABELS + wait.from * PLOT - 6;
      const to = LABELS + wait.to * PLOT + 6;
      fireEvent.pointerDown(clock(), { clientX: from, button: 0, pointerId: 1 });
      fireEvent.pointerMove(clock(), { clientX: to, pointerId: 1 });
      fireEvent.pointerUp(clock(), { clientX: to, pointerId: 1 });
      const [start, end] = store.getState().timeWindow ?? [0, 0];
      expect(start).toBeLessThanOrEqual(wait.start);
      expect(end).toBeGreaterThanOrEqual(wait.end);
    });
  });

  describe("the time window", () => {
    it("brushes the shared window with a drag, outlined while dragging", () => {
      const store = setup();
      fireEvent.pointerDown(clock(), { clientX: LABELS + 100, button: 0, pointerId: 1 });
      fireEvent.pointerMove(clock(), { clientX: LABELS + 300, pointerId: 1 });
      expect(screen.getByTestId("timeline-brushing")).toHaveAttribute("width", "200");
      fireEvent.pointerUp(clock(), { clientX: LABELS + 300, pointerId: 1 });
      expect(screen.queryByTestId("timeline-brushing")).not.toBeInTheDocument();
      const [from, to] = store.getState().timeWindow ?? [0, 0];
      expect(from).toBeCloseTo(timeAt(100), -3);
      expect(to).toBeCloseTo(timeAt(300), -3);
      expect(screen.getByTestId("timeline-window")).toBeInTheDocument();
      // The clock stays where it was: a brush is not a click.
      expect(store.getState().cursor).toBeNull();
    });

    it("brushes right to left as well", () => {
      const store = setup();
      fireEvent.pointerDown(clock(), { clientX: LABELS + 300, button: 0, pointerId: 1 });
      fireEvent.pointerMove(clock(), { clientX: LABELS + 100, pointerId: 1 });
      fireEvent.pointerUp(clock(), { clientX: LABELS + 100, pointerId: 1 });
      const [from, to] = store.getState().timeWindow ?? [0, 0];
      expect(from).toBeLessThan(to);
    });

    it("names the window in a chip, counts what falls in it, and clears it from the chip", () => {
      const store = setup();
      const window = [timeAt(0), timeAt(PLOT / 2)] as const;
      act(() => store.getState().setTimeWindow(window));
      expect(screen.getByText(windowLabel(window))).toBeInTheDocument();
      expect(screen.getByText(/ in the window$/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /remove/i }));
      expect(store.getState().timeWindow).toBeNull();
      expect(screen.queryByTestId("timeline-window")).not.toBeInTheDocument();
    });

    it("clears the window on Escape", () => {
      const store = setup();
      const domain = domainOf(timeline().events);
      act(() => store.getState().setTimeWindow([domain[0], domain[1]]));
      fireEvent.keyDown(clock(), { key: "Escape" });
      expect(store.getState().timeWindow).toBeNull();
    });

    it("leaves a right-button press alone", () => {
      const store = setup();
      fireEvent.pointerDown(clock(), { clientX: LABELS + 100, button: 2, pointerId: 1 });
      fireEvent.pointerUp(clock(), { clientX: LABELS + 100, button: 2, pointerId: 1 });
      expect(store.getState().cursor).toBeNull();
    });
  });

  describe("hover over the density", () => {
    it("counts the transfers under the pointer's bar", () => {
      setup();
      fireEvent.pointerMove(clock(), { clientX: LABELS + 2, clientY: 40 });
      const tip = screen.getByTestId("viz-tooltip");
      expect(tip).toHaveTextContent("Transfers");
      expect(tip).toHaveTextContent(/From2026-06-01/);
      fireEvent.pointerLeave(clock());
      expect(screen.queryByTestId("viz-tooltip")).not.toBeInTheDocument();
    });
  });

  describe("observations", () => {
    const observations = () => timeline().events.filter((event) => event.kind === "observation");

    it("selects a marker on click, moves the clock to it, and adds with Shift", () => {
      const store = setup();
      const [first, second] = observations() as [TimelineEvent, TimelineEvent];
      const markers = screen.getAllByTestId("timeline-marker");
      fireEvent.click(markers[0] as Element);
      expect(store.getState().selectedIds).toEqual([first.id]);
      expect(store.getState().cursor).toBe(first.time);
      expect(markers[0]).toHaveAttribute("aria-pressed", "true");
      expect(markers[0]).toHaveAttribute("data-active");
      fireEvent.click(markers[1] as Element, { shiftKey: true });
      expect(store.getState().selectedIds).toEqual([first.id, second.id]);
      fireEvent.click(markers[0] as Element, { ctrlKey: true });
      expect(store.getState().selectedIds).toEqual([second.id]);
    });

    it("is one Tab stop; the arrows, Home and End move along, Enter selects", () => {
      const store = setup();
      const markers = screen.getAllByTestId("timeline-marker");
      const last = markers.length - 1;
      expect(markers.map((marker) => marker.getAttribute("tabindex"))).toEqual(
        markers.map((_, at) => (at === 0 ? "0" : "-1")),
      );
      act(() => (markers[0] as unknown as HTMLElement).focus());
      fireEvent.keyDown(markers[0] as Element, { key: "ArrowRight" });
      expect(document.activeElement).toBe(markers[1]);
      expect(markers[1]).toHaveAttribute("tabindex", "0");
      fireEvent.keyDown(markers[1] as Element, { key: "End" });
      expect(document.activeElement).toBe(markers[last]);
      fireEvent.keyDown(markers[last] as Element, { key: "ArrowRight" });
      expect(document.activeElement).toBe(markers[last]);
      fireEvent.keyDown(markers[last] as Element, { key: "Home" });
      expect(document.activeElement).toBe(markers[0]);
      fireEvent.keyDown(markers[0] as Element, { key: "Enter" });
      expect(store.getState().selectedIds).toEqual([observations()[0]?.id]);
    });

    it("hovers a marker in every view, with its name and time in the tooltip", () => {
      const store = setup();
      const [first] = observations() as [TimelineEvent];
      const marker = screen.getAllByTestId("timeline-marker")[0] as Element;
      fireEvent.pointerEnter(marker);
      expect(store.getState().hoveredId).toBe(first.id);
      const tip = within(screen.getByTestId("viz-tooltip"));
      expect(tip.getByText("Observation")).toBeInTheDocument();
      expect(tip.getByText(index.graph.getNodeAttributes(first.id).label)).toBeInTheDocument();
      fireEvent.pointerLeave(marker);
      expect(store.getState().hoveredId).toBeNull();
      expect(screen.queryByTestId("viz-tooltip")).not.toBeInTheDocument();
    });

    it("lights a marker another view hovers", () => {
      const store = setup();
      const [first] = observations() as [TimelineEvent];
      act(() => store.getState().hover(first.id));
      expect(screen.getAllByTestId("timeline-marker")[0]).toHaveAttribute("data-active");
    });
  });

  describe("the selection's transfers", () => {
    it("marks each transfer of the selected or hovered wallets over the density", () => {
      const store = setup();
      expect(screen.queryAllByTestId("timeline-mark")).toHaveLength(0);
      const transfers = timeline().events.filter((event) => event.kind === "transfer");
      const wallet = (transfers[0] as TimelineEvent).nodes.find((id) => id.startsWith("wallet:"));
      if (!wallet) throw new Error("the first transfer names no wallet");
      const own = transfers.filter((event) => event.nodes.includes(wallet));
      const ticks = () => screen.getByTestId("timeline-mark").getAttribute("d")?.match(/M/g) ?? [];
      act(() => store.getState().select([wallet]));
      const drawn = ticks().length;
      expect(drawn).toBeGreaterThan(0);
      expect(drawn).toBeLessThanOrEqual(own.length);
      act(() => {
        store.getState().clearSelection();
        store.getState().hover(wallet);
      });
      expect(ticks()).toHaveLength(drawn);
    });

    it("draws one element however many transfers a wallet has, a tick per half pixel at most", () => {
      const store = setup();
      const wallets = [...(index.nodesByKind.get("wallet") ?? [])];
      act(() => store.getState().select(wallets));
      const [mark, ...others] = screen.getAllByTestId("timeline-mark");
      expect(others).toEqual([]);
      const places = mark?.getAttribute("d")?.match(/M[^ ]+/g) ?? [];
      expect(new Set(places).size).toBe(places.length);
      expect(places.length).toBeLessThanOrEqual(2 * 2_000);
    });
  });

  describe("the store", () => {
    it("uses the session's selection when none is given", () => {
      render(
        <TooltipProvider>
          <TimelineView index={index} />
        </TooltipProvider>,
      );
      fireEvent.click(screen.getAllByTestId("timeline-marker")[0] as Element);
      expect(selection.getState().selectedIds).toHaveLength(1);
      expect(selection.getState().cursor).not.toBeNull();
    });
  });

  describe("windowLabel", () => {
    it("names the day once when both ends share it, in UTC", () => {
      const from = Date.parse("2026-06-01T03:00:00Z");
      expect(windowLabel([from, Date.parse("2026-06-01T04:30:00Z")])).toBe(
        "2026-06-01 03:00–04:30 UTC",
      );
      expect(windowLabel([from, Date.parse("2026-06-02T01:15:00Z")])).toBe(
        "2026-06-01 03:00 – 2026-06-02 01:15 UTC",
      );
    });
  });
});
