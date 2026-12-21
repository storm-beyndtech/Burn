import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SectionHeader } from "./SectionHeader";

afterEach(cleanup);

const toggle = () => screen.getByRole("button", { name: /Wallets/ });

describe("SectionHeader", () => {
  describe("title", () => {
    it("is a level-3 heading holding the toggle", () => {
      render(<SectionHeader title="Wallets" onToggle={() => {}} />);

      expect(screen.getByRole("heading", { level: 3, name: "Wallets" })).toContainElement(toggle());
    });
  });

  describe("collapsed", () => {
    it("is open by default", () => {
      render(<SectionHeader title="Wallets" onToggle={() => {}} />);

      expect(toggle()).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByTestId("icon")).toHaveAttribute("data-icon", "chevron-down");
    });

    it("closed, points right and says so", () => {
      render(<SectionHeader title="Wallets" collapsed onToggle={() => {}} />);

      expect(toggle()).toHaveAttribute("aria-expanded", "false");
      expect(screen.getByTestId("icon")).toHaveAttribute("data-icon", "chevron-right");
      expect(screen.getByTestId("section-header")).toHaveAttribute("data-collapsed");
    });
  });

  describe("onToggle", () => {
    it("runs on a click", () => {
      const onToggle = vi.fn();
      render(<SectionHeader title="Wallets" onToggle={onToggle} />);

      fireEvent.click(toggle());

      expect(onToggle).toHaveBeenCalledTimes(1);
    });
  });

  describe("actions", () => {
    it("sit outside the toggle", () => {
      const onToggle = vi.fn();
      render(
        <SectionHeader
          title="Wallets"
          onToggle={onToggle}
          actions={
            <button type="button" aria-label="Add">
              +
            </button>
          }
        />,
      );
      const add = screen.getByRole("button", { name: "Add" });

      fireEvent.click(add);

      expect(toggle()).not.toContainElement(add);
      expect(onToggle).not.toHaveBeenCalled();
    });
  });

  describe("count", () => {
    it("shows in a badge, zero included", () => {
      render(<SectionHeader title="Wallets" count={0} onToggle={() => {}} />);

      expect(screen.getByTestId("badge")).toHaveTextContent("0");
    });

    it("is absent when not given", () => {
      render(<SectionHeader title="Wallets" onToggle={() => {}} />);

      expect(screen.queryByTestId("badge")).not.toBeInTheDocument();
    });
  });

  it("points aria-controls at the body", () => {
    render(<SectionHeader title="Wallets" controls="wallets-body" onToggle={() => {}} />);

    expect(toggle()).toHaveAttribute("aria-controls", "wallets-body");
  });
});
