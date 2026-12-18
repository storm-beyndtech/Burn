import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Tooltip, TooltipProvider } from "./Tooltip";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const trigger = () => screen.getByRole("button", { name: "Toggle left group" });

function renderTooltip(props: Partial<Parameters<typeof Tooltip>[0]> = {}) {
  return render(
    <Tooltip content="Hide explorer" {...props}>
      <button type="button">Toggle left group</button>
    </Tooltip>,
  );
}

describe("Tooltip", () => {
  describe("content", () => {
    it("shows on focus and describes the trigger", async () => {
      renderTooltip();
      act(() => trigger().focus());

      const tooltip = await screen.findByRole("tooltip");
      expect(tooltip).toHaveTextContent("Hide explorer");
      expect(trigger()).toHaveAttribute("aria-describedby", tooltip.id);
    });

    it("is closed until the trigger is focused or hovered", () => {
      renderTooltip();

      expect(screen.queryByRole("tooltip")).toBeNull();
    });

    it("closes on Escape", async () => {
      renderTooltip();
      act(() => trigger().focus());
      await screen.findByRole("tooltip");
      fireEvent.keyDown(trigger(), { key: "Escape" });

      expect(screen.queryByRole("tooltip")).toBeNull();
    });
  });

  describe("side", () => {
    it("opens on top by default", async () => {
      renderTooltip();
      act(() => trigger().focus());

      expect(await screen.findByTestId("tooltip")).toHaveAttribute("data-side", "top");
    });

    it("opens on the given side", async () => {
      renderTooltip({ side: "right" });
      act(() => trigger().focus());

      expect(await screen.findByTestId("tooltip")).toHaveAttribute("data-side", "right");
    });
  });

  describe("kbd", () => {
    it("lists each key", async () => {
      renderTooltip({ kbd: ["Ctrl", "B"] });
      act(() => trigger().focus());

      const keys = (await screen.findByTestId("tooltip")).querySelectorAll("kbd");
      expect([...keys].map((key) => key.textContent)).toEqual(["Ctrl", "B"]);
    });

    it("shows no keys when none are given", async () => {
      renderTooltip();
      act(() => trigger().focus());

      expect((await screen.findByTestId("tooltip")).querySelector("kbd")).toBeNull();
    });
  });

  describe("children", () => {
    it("keeps the trigger as the element passed in", () => {
      renderTooltip();

      expect(trigger().tagName).toBe("BUTTON");
    });
  });

  it("waits --tooltip-delay before opening on hover", () => {
    vi.useFakeTimers();
    render(
      <TooltipProvider>
        <Tooltip content="Hide explorer">
          <button type="button">Toggle left group</button>
        </Tooltip>
      </TooltipProvider>,
    );
    fireEvent.pointerMove(trigger(), { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(499));
    expect(screen.queryByTestId("tooltip")).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByTestId("tooltip")).toBeInTheDocument();
  });
});
