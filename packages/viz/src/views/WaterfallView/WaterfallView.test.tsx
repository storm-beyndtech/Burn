// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import type { AgentRun } from "@burn/case-model";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSelectionStore, selection } from "../../store/selection";
import { WaterfallView, type WaterfallViewProps } from "./WaterfallView";

afterEach(() => {
  cleanup();
  act(() => selection.getState().reset());
});

const START = Date.parse("2026-12-01T09:00:00Z");
const call = (at: number, change: Partial<AgentRun> = {}): AgentRun => ({
  id: `call-${at}`,
  run: "run-1",
  tool: "chain_history",
  start: new Date(START + at * 10_000).toISOString(),
  end: new Date(START + at * 10_000 + 5000).toISOString(),
  cost: { credits: 1, usd: null },
  result: "ok",
  receipts: [],
  producedIds: [],
  request: "{}",
  ...change,
});
const many = (count: number) => Array.from({ length: count }, (_, at) => call(at));
function setup(props: Partial<WaterfallViewProps> = {}, store = createSelectionStore()) {
  render(<WaterfallView runs={many(3)} store={store} {...props} />);
  return store;
}
const rows = () => screen.getAllByTestId("waterfall-call");
const row = (at: number) => {
  const found = rows().find((each) => each.dataset.row === String(at));
  if (!found) throw new Error(`row ${at} isn't drawn`);
  return found;
};
const bar = (at: number) => within(row(at)).getByTestId("waterfall-bar").style;
const px = (value: string) => Number.parseFloat(value);

describe("WaterfallView", () => {
  it("draws a call per row, in the order they started, and says all of it in words", () => {
    setup({
      runs: [
        call(1, { result: "timeout", reason: "No answer", cost: { credits: 0, usd: null } }),
        call(0),
      ],
    });
    expect(row(0)).toHaveAccessibleName(
      /^chain_history ?, Done, 5 s ?, 1 ?credits ?, 2026-12-01 09:00:00 UTC$/,
    );
    expect(row(1)).toHaveAccessibleName(
      /^chain_history ?, 5 s · Timed out ?, no credits ?, 2026-12-01 09:00:10 UTC$/,
    );
  });

  it("starts each bar where the last one had ended or later, and draws the shortest", () => {
    setup({ runs: [...many(3), call(3, { end: call(3).start })] });
    expect(px(bar(0).insetInlineStart)).toBe(0);
    for (const at of [1, 2, 3])
      expect(px(bar(at).insetInlineStart)).toBeGreaterThanOrEqual(
        px(bar(at - 1).insetInlineStart) + px(bar(at - 1).inlineSize),
      );
    expect(px(bar(3).inlineSize)).toBe(3);
    // 640 wide, less the tool and cost columns: the last instant is still inside.
    expect(px(bar(3).insetInlineStart)).toBeCloseTo(640 - 152 - 152 - 3);
  });

  it("adds up what it shows, and says when a price isn't known", () => {
    setup({
      runs: [
        call(0, { cost: { credits: 0.25, usd: 0.0005 } }),
        call(1),
        call(2, { result: "error", reason: "503" }),
      ],
    });
    const totals = screen.getByTestId("waterfall-totals");
    for (const words of [
      "3 calls",
      "Done 2",
      "Failed 1",
      "15 s",
      "2.25 credits",
      "$0.0005, and 2 with no price",
    ])
      expect(totals).toHaveTextContent(words);
  });

  it("gives the results a line of their own in a narrow panel (BW-10-10)", () => {
    const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(520);
    const height = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
    setup();
    expect(screen.getByTestId("waterfall-totals")).toHaveAttribute("data-lines", "2");
    cleanup();
    width.mockReturnValue(1200);
    setup();
    expect(screen.getByTestId("waterfall-totals")).toHaveAttribute("data-lines", "1");
    width.mockRestore();
    height.mockRestore();
  });

  it("follows the shared time window", () => {
    const store = setup();
    act(() => store.getState().setTimeWindow([START + 9000, START + 16_000]));
    expect(rows()).toHaveLength(1);
    expect(screen.getByTestId("waterfall-totals")).toHaveTextContent("1 of 3 calls");
    act(() => store.getState().setTimeWindow([START - 9000, START - 1000]));
    expect(screen.getByTestId("waterfall-view")).toHaveTextContent("No agent call in this time");
  });

  it("selects a call for every view, and shows one picked elsewhere", () => {
    const store = setup({ runs: many(500) });
    fireEvent.click(row(2));
    expect(store.getState().selectedIds).toEqual(["run:call-2"]);
    expect(row(2)).toHaveAttribute("aria-pressed", "true");

    act(() => store.getState().select(["run:call-400"]));
    expect(row(400)).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("waterfall-rows").scrollTop).toBeGreaterThan(0);
  });

  it("draws the rows on screen and no more, on an axis of their own", () => {
    setup({ runs: many(2000) });
    expect(rows().length).toBeLessThan(40);
    const before = px(bar(0).inlineSize);
    expect(before).toBeGreaterThan(3);
    const scroller = screen.getByTestId("waterfall-rows");
    scroller.scrollTop = 22 * 1000;
    fireEvent.scroll(scroller);
    expect(px(bar(1000).insetInlineStart)).toBeCloseTo(0);
    expect(px(bar(1000).inlineSize)).toBeCloseTo(before, 0);
  });

  it("keeps the picked call in sight when a pane takes room, and leaves other rows alone", () => {
    let height = 560;
    const told = new Set<() => void>();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(tell: () => void) {
          told.add(tell);
        }
        observe() {}
        disconnect() {}
      },
    );
    const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(640);
    const tall = vi.spyOn(HTMLElement.prototype, "clientHeight", "get");
    tall.mockImplementation(() => height);
    const resize = (next: number) =>
      act(() => {
        height = next;
        for (const tell of told) tell();
      });
    try {
      const store = setup({ runs: many(200) });
      const scroller = screen.getByTestId("waterfall-rows");
      act(() => store.getState().select(["run:call-60"]));
      const before = scroller.scrollTop;
      expect(before).toBeGreaterThan(0);
      resize(280);
      expect(scroller.scrollTop).toBe(before + 280);

      resize(560);
      fireEvent.scroll(scroller, { target: { scrollTop: 0 } });
      resize(280);
      expect(scroller.scrollTop).toBe(0);
    } finally {
      width.mockRestore();
      tall.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("moves between the calls with the arrow keys, on one Tab stop", () => {
    setup({ runs: many(500) });
    const stops = () => rows().filter((each) => each.tabIndex === 0);
    expect(stops()).toEqual([row(0)]);
    row(0).focus();
    fireEvent.keyDown(row(0), { key: "ArrowDown" });
    expect(row(1)).toHaveFocus();
    fireEvent.keyDown(row(1), { key: "End" });
    expect(row(499)).toHaveFocus();
    expect(stops()).toEqual([row(499)]);
    fireEvent.keyDown(row(499), { key: "Home" });
    expect(row(0)).toHaveFocus();
  });

  it("folds a long wait between two runs, and marks where the next begins", () => {
    const hour = 3_600_000;
    const next = (at: number) =>
      call(at, {
        run: "run-2",
        start: new Date(START + 5 * hour + at * 10_000).toISOString(),
        end: new Date(START + 5 * hour + at * 10_000 + 5000).toISOString(),
      });
    setup({ runs: [...many(3), next(3), next(4)] });
    expect(screen.getByTestId("waterfall-axis")).toHaveTextContent("5h");
    const marked = document.querySelectorAll("li[data-first]");
    expect(marked).toHaveLength(1);
    expect(marked[0]).toContainElement(row(3));
  });

  it("reads a call out on hover", () => {
    setup();
    fireEvent.pointerMove(row(1), { clientX: 10, clientY: 10 });
    expect(screen.getByTestId("viz-tooltip")).toHaveTextContent("run-1");
    fireEvent.pointerLeave(row(1));
    expect(screen.queryByTestId("viz-tooltip")).toBeNull();
  });

  it.each([
    [{ runs: null }, "loading", "Loading the case"],
    [{ runs: [] }, "empty", "No agent has worked on this case yet."],
    [{ error: "line 3 is not a call" }, "error", "line 3 is not a call"],
  ])("says so when there are no calls to show (%#)", (props, state, words) => {
    setup(props);
    expect(screen.getByTestId("waterfall-view")).toHaveAttribute("data-state", state);
    expect(screen.getByTestId("waterfall-view")).toHaveTextContent(words);
    expect(screen.queryByTestId("waterfall-rows")).toBeNull();
  });
});
