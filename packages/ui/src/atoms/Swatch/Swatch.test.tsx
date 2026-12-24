import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Swatch, tokenVar } from "./Swatch";

afterEach(cleanup);

const swatch = () => screen.getByTestId("swatch");

describe("Swatch", () => {
  describe("token", () => {
    it("fills with the token's variable", () => {
      render(<Swatch token="surface0" />);

      expect(swatch().style.getPropertyValue("--swatch-color")).toBe("var(--surface-0)");
      expect(swatch()).toHaveAttribute("data-token", "surface0");
    });

    it.each([
      ["accent", "var(--accent)"],
      ["selectionBgInactive", "var(--selection-bg-inactive)"],
      ["vizSeq9", "var(--viz-seq-9)"],
      ["vizGroup12", "var(--viz-group-12)"],
    ] as const)("names %s as the tokens build does", (token, variable) => {
      expect(tokenVar(token)).toBe(variable);
    });
  });

  describe("size", () => {
    it("is md by default", () => {
      render(<Swatch token="accent" />);

      expect(swatch().className).toMatch(/_md_/);
    });

    it("applies sm", () => {
      render(<Swatch token="accent" size="sm" />);

      expect(swatch().className).toMatch(/_sm_/);
    });
  });

  describe("shape", () => {
    it("is square by default", () => {
      render(<Swatch token="accent" />);

      expect(swatch().className).toMatch(/_square_/);
    });

    it.each(["circle", "line", "dashes"] as const)("applies %s", (shape) => {
      render(<Swatch token="accent" shape={shape} />);

      expect(swatch().className).toMatch(new RegExp(`_${shape}_`));
    });
  });

  it("is hidden from assistive tech; the label beside it names the colour", () => {
    render(<Swatch token="accent" />);

    expect(swatch()).toHaveAttribute("aria-hidden", "true");
  });
});
