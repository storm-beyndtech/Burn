import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FilterGroup, type FilterOption } from "./FilterGroup";

afterEach(cleanup);

const options: FilterOption[] = [
  { value: "wallet", label: "Wallet", count: 1240, token: "kindWallet" },
  { value: "tx", label: "Transaction", count: 586, token: "kindTx" },
  { value: "program", label: "Program", count: 0 },
];

const box = (name: string) => screen.getByRole("checkbox", { name: new RegExp(name) });

describe("FilterGroup", () => {
  describe("title", () => {
    it("names the group", () => {
      render(
        <FilterGroup title="Node kinds" options={options} selected={[]} onChange={() => {}} />,
      );

      expect(screen.getByRole("group", { name: "Node kinds" })).toBeInTheDocument();
    });
  });

  describe("options", () => {
    it("are checkboxes with label and count, in order", () => {
      render(
        <FilterGroup title="Node kinds" options={options} selected={[]} onChange={() => {}} />,
      );

      expect(screen.getAllByRole("checkbox")).toHaveLength(3);
      expect(screen.getAllByTestId("badge").map((badge) => badge.textContent)).toEqual([
        "1240",
        "586",
        "0",
      ]);
    });

    it("draw a swatch only when they have a token", () => {
      render(
        <FilterGroup title="Node kinds" options={options} selected={[]} onChange={() => {}} />,
      );

      expect(screen.getAllByTestId("swatch").map((swatch) => swatch.dataset.token)).toEqual([
        "kindWallet",
        "kindTx",
      ]);
    });

    it("at count 0 are disabled", () => {
      render(
        <FilterGroup title="Node kinds" options={options} selected={[]} onChange={() => {}} />,
      );

      expect(box("Program")).toBeDisabled();
      expect(box("Wallet")).toBeEnabled();
    });

    it("with none, the group says so", () => {
      render(<FilterGroup title="Node kinds" options={[]} selected={[]} onChange={() => {}} />);

      expect(screen.getByText("Nothing to filter yet")).toBeInTheDocument();
      expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    });
  });

  describe("selected", () => {
    it("checks the values that are on, with the check drawn", () => {
      render(
        <FilterGroup title="Node kinds" options={options} selected={["tx"]} onChange={() => {}} />,
      );

      expect(box("Transaction")).toBeChecked();
      expect(box("Wallet")).not.toBeChecked();
      expect(screen.getAllByTestId("icon").map((icon) => icon.dataset.icon)).toEqual(["check"]);
    });
  });

  describe("onChange", () => {
    it("adds a value, keeping the options' order", () => {
      const onChange = vi.fn();
      render(
        <FilterGroup title="Node kinds" options={options} selected={["tx"]} onChange={onChange} />,
      );

      fireEvent.click(box("Wallet"));

      expect(onChange).toHaveBeenCalledWith(["wallet", "tx"]);
    });

    it("removes a value", () => {
      const onChange = vi.fn();
      render(
        <FilterGroup
          title="Node kinds"
          options={options}
          selected={["wallet", "tx"]}
          onChange={onChange}
        />,
      );

      fireEvent.click(box("Wallet"));

      expect(onChange).toHaveBeenCalledWith(["tx"]);
    });

    it("drops selected values the options no longer list", () => {
      const onChange = vi.fn();
      render(
        <FilterGroup
          title="Node kinds"
          options={options}
          selected={["gone"]}
          onChange={onChange}
        />,
      );

      fireEvent.click(box("Wallet"));

      expect(onChange).toHaveBeenCalledWith(["wallet"]);
    });
  });
});
