import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ScrollArea } from "./ScrollArea";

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

describe("ScrollArea", () => {
  describe("axis", () => {
    it("is y by default", () => {
      render(<ScrollArea>Rows</ScrollArea>);

      expect(screen.getByTestId("scroll-area")).toHaveAttribute("data-axis", "y");
    });

    it.each(["x", "both"] as const)("accepts %s", (axis) => {
      render(<ScrollArea axis={axis}>Rows</ScrollArea>);

      expect(screen.getByTestId("scroll-area")).toHaveAttribute("data-axis", axis);
    });
  });

  describe("children", () => {
    it("renders its children inside a keyboard-focusable viewport", () => {
      render(
        <ScrollArea>
          <p>First receipt</p>
        </ScrollArea>,
      );

      const viewport = screen
        .getByText("First receipt")
        .closest("[data-radix-scroll-area-viewport]");
      expect(viewport).toHaveAttribute("tabindex", "0");
    });
  });

  it("passes HTML attributes to the root", () => {
    render(<ScrollArea aria-label="Receipts">Rows</ScrollArea>);

    expect(screen.getByTestId("scroll-area")).toHaveAttribute("aria-label", "Receipts");
  });
});
