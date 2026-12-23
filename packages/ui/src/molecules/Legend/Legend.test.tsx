import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Legend, type LegendItem } from "./Legend";

afterEach(cleanup);

const items: LegendItem[] = [
  { label: "Wallet", token: "kindWallet", shape: "circle" },
  { label: "Transaction", token: "kindTx", shape: "square" },
  { label: "Observed", token: "evidenceObserved", shape: "line" },
];

describe("Legend", () => {
  describe("items", () => {
    it("is a list with one row per item, in order", () => {
      render(<Legend items={items} />);

      expect(screen.getByRole("list", { name: "Legend" })).toBeInTheDocument();
      expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
        "Wallet",
        "Transaction",
        "Observed",
      ]);
    });

    it("draws each in its token and shape", () => {
      render(<Legend items={items} />);
      const swatches = screen.getAllByTestId("swatch");

      expect(swatches.map((swatch) => swatch.dataset.token)).toEqual([
        "kindWallet",
        "kindTx",
        "evidenceObserved",
      ]);
      expect(swatches[2]?.className).toMatch(/line/);
    });

    it("with none, is an empty list", () => {
      render(<Legend items={[]} />);

      expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    });
  });
});
