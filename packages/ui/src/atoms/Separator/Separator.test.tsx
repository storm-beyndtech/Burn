import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Separator } from "./Separator";

afterEach(cleanup);

// CSS module classes are hashed as _<name>_<hash>.
const hasClass = (name: string) =>
  new RegExp(`_${name}_`).test(screen.getByTestId("separator").className);

describe("Separator", () => {
  describe("orientation", () => {
    it.each(["horizontal", "vertical"] as const)("is a %s separator", (orientation) => {
      render(<Separator orientation={orientation} />);

      const separator = screen.getByRole("separator");
      expect(separator).toHaveAttribute("aria-orientation", orientation);
      expect(hasClass(orientation)).toBe(true);
    });
  });

  describe("inset", () => {
    it("is 0 by default", () => {
      render(<Separator orientation="horizontal" />);

      expect(hasClass("inset0")).toBe(true);
    });

    it.each([1, 2] as const)("applies inset %i", (inset) => {
      render(<Separator orientation="horizontal" inset={inset} />);

      expect(hasClass(`inset${inset}`)).toBe(true);
    });
  });

  it("is not focusable", () => {
    render(<Separator orientation="horizontal" />);

    expect(screen.getByRole("separator")).not.toHaveAttribute("tabindex");
  });
});
