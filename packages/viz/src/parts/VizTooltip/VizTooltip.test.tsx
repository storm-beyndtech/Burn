// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { VizTooltip } from "./VizTooltip";

afterEach(cleanup);

const rows = [
  { label: "From", value: "7xKX…3fQp" },
  { label: "Amount", value: "1,250.00 SOL" },
];

describe("VizTooltip", () => {
  describe("rows", () => {
    it("are label and value pairs, in order", () => {
      render(<VizTooltip rows={rows} x={0} y={0} />);

      expect(screen.getAllByRole("term").map((term) => term.textContent)).toEqual([
        "From",
        "Amount",
      ]);
      expect(screen.getAllByRole("definition").map((value) => value.textContent)).toEqual([
        "7xKX…3fQp",
        "1,250.00 SOL",
      ]);
    });
  });

  describe("x and y", () => {
    it("place it at the pointer, in whole pixels", () => {
      render(<VizTooltip rows={rows} x={120.4} y={48.6} />);

      expect(screen.getByTestId("viz-tooltip")).toHaveStyle({
        transform: "translate(120px, 49px)",
      });
    });
  });

  it("is a status region, read when it changes", () => {
    render(<VizTooltip rows={rows} x={0} y={0} />);

    expect(screen.getByRole("status")).toHaveTextContent("Amount1,250.00 SOL");
  });
});
