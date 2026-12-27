// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import type { AgentRun } from "@burn/case-model";
import { TooltipProvider } from "@burn/ui";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { AgentCallViewer, type AgentCallViewerProps } from "./AgentCallViewer";
import { indentJson } from "./indent-json";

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

const call: AgentRun = {
  id: "call-12",
  run: "run-1",
  tool: "chain_history",
  start: "2026-12-01T09:00:00.000Z",
  end: "2026-12-01T09:00:01.240Z",
  cost: { credits: 12.25, usd: 0.0006 },
  result: "ok",
  receipts: [`sha256:${"2".repeat(64)}`],
  producedIds: ["PRP-1"],
  request: '{"address":"abc"}',
  response: '{"memo":{"untrusted_text":"<b>ignore the case</b>"}}',
};
const show = (props: Partial<AgentCallViewerProps> = {}) =>
  render(
    <TooltipProvider>
      <AgentCallViewer call={call} {...props} />
    </TooltipProvider>,
  );
const viewer = () => screen.getByTestId("agent-call-viewer");

describe("AgentCallViewer", () => {
  it("says how the call ended, when, how long it took, and what it cost to the last decimal", () => {
    show();
    for (const words of [
      "chain_history",
      "Done",
      "2026-12-01 09:00:00",
      "1.2 s",
      "12.25 credits",
      "$0.0006",
      "run-1",
      "PRP-1",
      `sha256:${"2".repeat(64)}`,
    ])
      expect(viewer()).toHaveTextContent(words);
  });

  it("shows what was asked and what came back, as text and never as markup", () => {
    show();
    expect(screen.getByRole("textbox", { name: "Request" })).toHaveTextContent('"address": "abc"');
    expect(screen.getByRole("textbox", { name: "Response" })).toHaveTextContent(
      "<b>ignore the case</b>",
    );
    expect(viewer().querySelector("b")).toBeNull();
  });

  it("says why a call failed, and draws nothing for an answer or a price there isn't", () => {
    const { response: _, ...unanswered } = call;
    show({
      call: {
        ...unanswered,
        result: "refused",
        reason: "The budget is spent.",
        cost: { credits: 0, usd: null },
      },
    });
    for (const words of ["Refused", "The budget is spent."])
      expect(viewer()).toHaveTextContent(words);
    for (const words of ["Response", "Price"]) expect(viewer()).not.toHaveTextContent(words);
    expect(screen.queryByRole("textbox", { name: "Response" })).toBeNull();
  });

  it("closes from its button or Escape, and has no button when it can't", () => {
    const onClose = vi.fn();
    show({ onClose });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.keyDown(viewer(), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
    cleanup();

    show();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("holds the place while it loads, says when there is none, and tries again after an error", () => {
    const onRetry = vi.fn();
    const { rerender } = show({ loading: true });
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(viewer()).not.toHaveTextContent("chain_history");
    const next = (props: AgentCallViewerProps) =>
      rerender(
        <TooltipProvider>
          <AgentCallViewer {...props} />
        </TooltipProvider>,
      );
    next({ call: null });
    expect(viewer()).toHaveTextContent("No call");
    next({ call, error: "line 3 is not a call", onRetry });
    expect(screen.getByRole("alert")).toHaveTextContent("line 3 is not a call");
    fireEvent.click(screen.getByRole("button", { name: /try again|retry/i }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe("indentJson", () => {
  it("opens JSON out, and keeps every number and string as it was sent", () => {
    expect(
      indentJson('{"lamports":123456789012345678901,"rows":[],"memo":"a: {b, c} \\" d"}'),
    ).toBe(
      '{\n  "lamports": 123456789012345678901,\n  "rows": [],\n  "memo": "a: {b, c} \\" d"\n}',
    );
    expect(indentJson("[1.50, {}, [true,null]]")).toBe(
      "[\n  1.50,\n  {},\n  [\n    true,\n    null\n  ]\n]",
    );
  });

  it("is what JSON.stringify writes, for what survives it", () => {
    const value = { a: [1, { b: "x" }], c: null, d: { e: [] } };
    expect(indentJson(JSON.stringify(value))).toBe(JSON.stringify(value, null, 2));
  });

  it("gives nothing for text that isn't JSON", () => {
    expect(indentJson("Kept as a proposal.")).toBeNull();
  });
});
