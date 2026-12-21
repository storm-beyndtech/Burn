import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Badge } from "./Badge";

afterEach(cleanup);

const badge = () => screen.getByTestId("badge");

describe("Badge", () => {
  describe("children", () => {
    it("shows a count", () => {
      render(<Badge>12</Badge>);

      expect(badge()).toHaveTextContent("12");
    });

    it("shows a short label", () => {
      render(<Badge>new</Badge>);

      expect(badge()).toHaveTextContent("new");
    });
  });

  describe("tone", () => {
    it("is neutral by default", () => {
      render(<Badge>3</Badge>);

      expect(badge()).toHaveAttribute("data-tone", "neutral");
      expect(badge().className).toMatch(/_neutral_/);
    });

    it.each(["accent", "danger", "warning", "success"] as const)("applies %s", (tone) => {
      render(<Badge tone={tone}>3</Badge>);

      expect(badge()).toHaveAttribute("data-tone", tone);
      expect(badge().className).toMatch(new RegExp(`_${tone}_`));
    });
  });

  it("is plain text to assistive tech, read with what it sits beside", () => {
    render(<Badge>3</Badge>);

    expect(badge().tagName).toBe("SPAN");
    expect(badge()).not.toHaveAttribute("role");
  });
});
