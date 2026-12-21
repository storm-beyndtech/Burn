import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "../../atoms/Tooltip";
import { FilterChip, type FilterChipProps } from "./FilterChip";

afterEach(cleanup);

const chip = (props: Partial<FilterChipProps> = {}) =>
  render(
    <TooltipProvider>
      <FilterChip label="08-24 21:00 – 22:00" onRemove={() => {}} {...props} />
    </TooltipProvider>,
  );

const remove = () => screen.getByRole("button", { name: "Remove 08-24 21:00 – 22:00" });

describe("FilterChip", () => {
  describe("label", () => {
    it("is shown and names the remove button", () => {
      chip();

      expect(screen.getByText("08-24 21:00 – 22:00")).toBeInTheDocument();
      expect(remove()).toBeInTheDocument();
    });
  });

  describe("onRemove", () => {
    it("runs when remove is clicked", () => {
      const onRemove = vi.fn();
      chip({ onRemove });

      fireEvent.click(remove());

      expect(onRemove).toHaveBeenCalledTimes(1);
    });
  });

  describe("icon", () => {
    it("shows before the label when given", () => {
      chip({ icon: "timeline" });

      expect(screen.getAllByTestId("icon")[0]).toHaveAttribute("data-icon", "timeline");
    });

    it("is absent otherwise, leaving only the remove icon", () => {
      chip();

      expect(screen.getAllByTestId("icon").map((icon) => icon.dataset.icon)).toEqual(["close"]);
    });
  });

  describe("active", () => {
    it("holds while Space is down on remove", () => {
      chip();

      fireEvent.keyDown(remove(), { key: " " });
      expect(screen.getByTestId("filter-chip")).toHaveAttribute("data-active");

      fireEvent.keyUp(remove(), { key: " " });
      expect(screen.getByTestId("filter-chip")).not.toHaveAttribute("data-active");
    });

    it("holds from a pointer press to its release", () => {
      chip();

      fireEvent.pointerDown(remove());
      expect(screen.getByTestId("filter-chip")).toHaveAttribute("data-active");

      fireEvent.pointerUp(window);
      expect(screen.getByTestId("filter-chip")).not.toHaveAttribute("data-active");
    });
  });
});
