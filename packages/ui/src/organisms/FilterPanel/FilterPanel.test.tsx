import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "../../atoms/Tooltip";
import { FilterPanel, type FilterPanelProps } from "./FilterPanel";

beforeAll(() => {
  // jsdom has no ResizeObserver; Radix Slider measures its thumbs with it.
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

const full: Omit<FilterPanelProps, "onChange"> = {
  groups: [
    {
      id: "nodeKinds",
      title: "Node kinds",
      options: [
        { value: "wallet", label: "Wallet", count: 12, token: "kindWallet" },
        { value: "tx", label: "Transaction", count: 30, token: "kindTx" },
      ],
      selected: ["wallet"],
    },
  ],
  sliders: [{ id: "minConfidence", label: "Confidence", value: 0.5, min: 0, max: 1 }],
  colorGroups: [
    { query: "label:exit", token: "vizGroup1" },
    { query: "kind:tx", token: "vizGroup2" },
  ],
};

const panel = (props: Partial<FilterPanelProps> = {}) => {
  const onChange = vi.fn();
  render(
    <TooltipProvider>
      <FilterPanel {...full} onChange={onChange} {...props} />
    </TooltipProvider>,
  );
  return onChange;
};

describe("FilterPanel", () => {
  describe("groups", () => {
    it("show as FilterGroups under Values and report their selection", () => {
      const onChange = panel();

      fireEvent.click(screen.getByRole("checkbox", { name: /Transaction/ }));

      expect(screen.getByRole("group", { name: "Node kinds" })).toBeInTheDocument();
      expect(onChange).toHaveBeenCalledWith({
        type: "group",
        id: "nodeKinds",
        selected: ["wallet", "tx"],
      });
    });
  });

  describe("sliders", () => {
    it("show under Ranges and report their value", () => {
      const onChange = panel();

      fireEvent.keyDown(screen.getByRole("slider", { name: "Confidence" }), { key: "ArrowRight" });

      expect(onChange).toHaveBeenCalledWith({ type: "slider", id: "minConfidence", value: 0.51 });
    });
  });

  describe("colorGroups", () => {
    it("show as rows with a count, and report each edit by place", () => {
      const onChange = panel();
      const rows = screen.getAllByTestId("color-group-row");

      fireEvent.change(within(rows[1] as HTMLElement).getByRole("textbox"), {
        target: { value: "kind:wallet" },
      });
      fireEvent.click(within(rows[0] as HTMLElement).getByRole("button", { name: "Move down" }));
      fireEvent.click(
        within(rows[1] as HTMLElement).getByRole("button", { name: "Remove colour group" }),
      );
      fireEvent.click(screen.getByRole("button", { name: "Add colour group" }));

      expect(rows).toHaveLength(2);
      expect(onChange.mock.calls.map(([change]) => change)).toEqual([
        { type: "color-group-query", index: 1, query: "kind:wallet" },
        { type: "color-group-move", index: 0, direction: "down" },
        { type: "color-group-remove", index: 1 },
        { type: "color-group-add" },
      ]);
    });

    it("say so when there are none", () => {
      panel({ colorGroups: [] });

      expect(screen.getByText(/No colour groups/)).toBeInTheDocument();
    });

    it("are left out when not given", () => {
      panel({ colorGroups: undefined as never });

      expect(screen.queryByRole("button", { name: /Colour groups/ })).not.toBeInTheDocument();
    });
  });

  describe("onChange", () => {
    it("reports reset, for the view to apply its defaults", () => {
      const onChange = panel();

      fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));

      expect(onChange).toHaveBeenCalledWith({ type: "reset" });
    });
  });

  describe("sections", () => {
    it("collapse and open from their headers", () => {
      panel();
      const values = screen.getByRole("button", { name: /Values/ });

      fireEvent.click(values);
      expect(values).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByRole("group", { name: "Node kinds" })).not.toBeInTheDocument();

      fireEvent.click(values);
      expect(screen.getByRole("group", { name: "Node kinds" })).toBeInTheDocument();
    });
  });

  describe("empty", () => {
    it("with nothing to filter, says so and offers no reset", () => {
      render(<FilterPanel groups={[]} sliders={[]} onChange={() => {}} />);

      expect(screen.getByText("No filters for this view")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Reset filters" })).not.toBeInTheDocument();
    });
  });
});
