import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Surface } from "./Surface";

afterEach(cleanup);

describe("Surface", () => {
  describe("level", () => {
    it.each([0, 1, 2, 3] as const)("renders level %i", (level) => {
      render(<Surface level={level}>content</Surface>);

      const surface = screen.getByTestId("surface");
      expect(surface).toHaveAttribute("data-level", String(level));
      expect(surface.className).toMatch(new RegExp(`level${level}`));
    });

    it("adds the popover shadow only at level 3", () => {
      render(<Surface level={3}>raised</Surface>);

      expect(screen.getByTestId("surface").className).toMatch(/level3/);
    });
  });

  describe("bordered", () => {
    it("is off by default", () => {
      render(<Surface level={1}>content</Surface>);

      expect(screen.getByTestId("surface").className).not.toMatch(/bordered/);
    });

    it("adds the border when set", () => {
      render(
        <Surface level={1} bordered>
          content
        </Surface>,
      );

      expect(screen.getByTestId("surface").className).toMatch(/bordered/);
    });
  });

  describe("as", () => {
    it("renders a div by default", () => {
      render(<Surface level={2}>content</Surface>);

      expect(screen.getByTestId("surface").tagName).toBe("DIV");
    });

    it("renders the given element, keeping its role", () => {
      render(
        <Surface level={2} as="section" aria-label="Case summary">
          content
        </Surface>,
      );

      expect(screen.getByRole("region", { name: "Case summary" })).toBe(
        screen.getByTestId("surface"),
      );
    });
  });

  describe("children", () => {
    it("renders its children", () => {
      render(<Surface level={0}>Inside the surface</Surface>);

      expect(screen.getByTestId("surface")).toHaveTextContent("Inside the surface");
    });
  });
});
