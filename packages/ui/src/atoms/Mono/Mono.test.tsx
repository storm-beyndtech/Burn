import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Mono } from "./Mono";

afterEach(cleanup);

// CSS module classes are hashed as _<name>_<hash>.
const hasClass = (name: string) =>
  new RegExp(`_${name}_`).test(screen.getByTestId("mono").className);

describe("Mono", () => {
  describe("size", () => {
    it.each(["xs", "sm", "md"] as const)("applies the %s step", (size) => {
      render(<Mono size={size}>412.500</Mono>);

      expect(hasClass(size)).toBe(true);
    });
  });

  describe("tone", () => {
    it("is default by default", () => {
      render(<Mono size="sm">412.500</Mono>);

      expect(hasClass("default")).toBe(true);
    });

    it.each(["muted", "faint", "accent", "danger", "success"] as const)("applies %s", (tone) => {
      render(
        <Mono size="sm" tone={tone}>
          412.500
        </Mono>,
      );

      expect(hasClass(tone)).toBe(true);
    });
  });

  describe("children", () => {
    it("renders the value as text in a span", () => {
      render(<Mono size="sm">GeUn…a1F3</Mono>);

      const mono = screen.getByTestId("mono");
      expect(mono.tagName).toBe("SPAN");
      expect(mono).toHaveTextContent("GeUn…a1F3");
    });
  });
});
