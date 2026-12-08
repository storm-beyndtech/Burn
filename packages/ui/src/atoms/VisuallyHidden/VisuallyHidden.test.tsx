import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { VisuallyHidden } from "./VisuallyHidden";

afterEach(cleanup);

describe("VisuallyHidden", () => {
  describe("children", () => {
    it("names the control it sits in", () => {
      render(
        <button type="button">
          ×<VisuallyHidden>Close receipt</VisuallyHidden>
        </button>,
      );

      expect(screen.getByRole("button", { name: /Close receipt/ })).toBeInTheDocument();
    });

    it("stays in the accessibility tree but is clipped out of view", () => {
      render(<VisuallyHidden>3 of 4 receipts verified</VisuallyHidden>);

      const hidden = screen.getByTestId("visually-hidden");
      expect(hidden).toHaveTextContent("3 of 4 receipts verified");
      expect(hidden).not.toHaveAttribute("aria-hidden");
      expect(hidden.style.position).toBe("absolute");
      expect(hidden.style.overflow).toBe("hidden");
    });
  });
});
