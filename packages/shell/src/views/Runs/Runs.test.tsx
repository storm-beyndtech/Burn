import "@testing-library/jest-dom/vitest";
import type { AgentRun } from "@burn/case-model";
import { TooltipProvider } from "@burn/ui";
import { createSelectionStore, WaterfallView } from "@burn/viz";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Runs, type RunsProps } from "./Runs";

// jsdom has no WebGL, and sigma reads WebGL's constants as viz loads. Nothing is drawn here.
vi.hoisted(() => {
  const constants = new Proxy({}, { get: () => 0 });
  const scope = globalThis as Record<string, unknown>;
  scope.WebGLRenderingContext ??= constants;
  scope.WebGL2RenderingContext ??= constants;
});
beforeAll(() => {
  // jsdom has no ResizeObserver; Radix ScrollArea measures with it.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(cleanup);

const START = Date.parse("2026-12-01T09:00:00Z");
const call = (at: number, change: Partial<AgentRun> = {}): AgentRun => ({
  id: `call-${at}`,
  run: "run-1",
  tool: "case_notes",
  start: new Date(START + at * 10_000).toISOString(),
  end: new Date(START + at * 10_000 + 5000).toISOString(),
  cost: { credits: 0, usd: null },
  result: "ok",
  receipts: [],
  producedIds: [],
  request: "{}",
  ...change,
});
const log = [
  call(0),
  call(1, { tool: "chain_history", cost: { credits: 12.25, usd: null } }),
  call(2, { tool: "chain_history", result: "timeout", reason: "No answer within 30 s." }),
  call(3, { tool: "chain_history", cost: { credits: 1, usd: null } }),
];
function setup(props: Partial<RunsProps> = {}, store = createSelectionStore()) {
  render(
    <TooltipProvider>
      <Runs runs={log} store={store} {...props} />
      <WaterfallView runs={props.runs === undefined ? log : props.runs} store={store} />
    </TooltipProvider>,
  );
  return store;
}
const view = () => within(screen.getByTestId("runs"));
const tool = (name: string) => within(view().getByRole("group", { name }));

describe("Runs", () => {
  it("groups the calls by tool, the dearest first, then by result, with what they add up to", () => {
    setup();
    expect(
      view()
        .getAllByTestId("runs-tool")
        .map((each) => each.ariaLabel),
    ).toEqual(["chain_history", "case_notes"]);
    expect(view().getByTestId("runs-total")).toHaveTextContent("4 calls20 s13.25 credits");
    expect(tool("chain_history").getByRole("button", { name: /^Done/ })).toHaveTextContent("2");
    expect(tool("chain_history").getByRole("button", { name: /^Timed out/ })).toHaveTextContent(
      "1",
    );
    expect(tool("case_notes").queryByRole("button", { name: /^Timed out/ })).toBeNull();
  });

  it("opens a result to its calls, and says why one failed", () => {
    setup();
    const row = tool("chain_history").getByRole("button", { name: /^Timed out/ });
    expect(row).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(row);
    expect(row).toHaveAttribute("aria-expanded", "true");
    expect(tool("chain_history").getByRole("button", { name: /No answer within/ })).toBeVisible();
    fireEvent.click(row);
    expect(tool("chain_history").queryByRole("button", { name: /No answer within/ })).toBeNull();
  });

  it("highlights the bar in the waterfall of the call it selects", () => {
    const store = setup();
    fireEvent.click(tool("chain_history").getByRole("button", { name: /^Timed out/ }));
    fireEvent.click(tool("chain_history").getByRole("button", { name: /No answer within/ }));
    expect(store.getState().selectedIds).toEqual(["run:call-2"]);
    const pressed = screen
      .getAllByTestId("waterfall-call")
      .filter((each) => each.getAttribute("aria-pressed") === "true");
    expect(pressed).toHaveLength(1);
    expect(pressed[0]).toHaveAccessibleName(/^chain_history ?, 5 s · Timed out/);
  });

  it("opens the group of a call picked in the waterfall, even past the first fifty", () => {
    const store = setup({ runs: Array.from({ length: 120 }, (_, at) => call(at)) });
    fireEvent.click(tool("case_notes").getByRole("button", { name: /^case_notes/ }));
    act(() => store.getState().select(["run:call-70"]));
    const current = view()
      .getAllByRole("button")
      .filter((each) => each.getAttribute("aria-current") === "true");
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent("12-01 09:11:40");
    const more = view().getByRole("button", { name: /^Show 20 more/ });
    fireEvent.click(more);
    expect(view().queryByRole("button", { name: /more/ })).toBeNull();
  });

  it("follows the shared time window", () => {
    const store = setup();
    act(() => store.getState().setTimeWindow([START, START + 1000]));
    expect(view().getAllByTestId("runs-tool")).toHaveLength(1);
    act(() => store.getState().setTimeWindow([START - 2000, START - 1000]));
    expect(view().getByText("None in this time window")).toBeVisible();
  });

  it.each([
    [{ runs: null }, "status", undefined],
    [{ runs: [] }, undefined, "No agent runs"],
    [{ error: "line 3 is not a call" }, "alert", "line 3 is not a call"],
  ])("says so when there are none to show (%#)", (props, role, words) => {
    setup(props);
    if (role) expect(view().getByRole(role)).toBeInTheDocument();
    if (words) expect(screen.getByTestId("runs")).toHaveTextContent(words);
    expect(view().queryAllByTestId("runs-tool")).toHaveLength(0);
  });
});
