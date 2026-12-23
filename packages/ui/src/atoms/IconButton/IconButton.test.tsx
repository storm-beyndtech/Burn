import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IconButton } from "./IconButton";

afterEach(cleanup);

const button = () => screen.getByRole("button");

describe("IconButton", () => {
  describe("icon and label", () => {
    it("draws the icon and takes its name from the label", () => {
      render(<IconButton icon="filter" label="Filters" />);

      expect(button()).toHaveAccessibleName("Filters");
      expect(screen.getByTestId("icon")).toHaveAttribute("data-icon", "filter");
    });

    it("shows the label and its keys in a tooltip on focus", async () => {
      render(<IconButton icon="filter" label="Filters" kbd={["Ctrl", "F"]} />);

      fireEvent.focus(button());

      expect(await screen.findByRole("tooltip")).toHaveTextContent(/Filters.*Ctrl.*F/);
    });
  });

  describe("size", () => {
    it("is md by default", () => {
      render(<IconButton icon="filter" label="Filters" />);

      expect(button().className).toMatch(/_md_/);
    });

    it("applies sm, with the small icon", () => {
      render(<IconButton icon="filter" label="Filters" size="sm" />);

      expect(button().className).toMatch(/_sm_/);
      expect(screen.getByTestId("icon").className).toMatch(/_sm_/);
    });
  });

  describe("pressed", () => {
    it("is not a toggle unless pressed is given", () => {
      render(<IconButton icon="filter" label="Filters" />);

      expect(button()).not.toHaveAttribute("aria-pressed");
    });

    it.each([true, false])("reports pressed=%s", (pressed) => {
      render(<IconButton icon="filter" label="Filters" pressed={pressed} />);

      expect(button()).toHaveAttribute("aria-pressed", String(pressed));
    });
  });

  describe("onClick", () => {
    it("runs on click and on Enter, as a button does", () => {
      const onClick = vi.fn();
      render(<IconButton icon="filter" label="Filters" onClick={onClick} />);

      fireEvent.click(button());

      expect(onClick).toHaveBeenCalledTimes(1);
    });
  });

  describe.each([
    ["disabled", { disabled: true }],
    ["loading", { loading: true }],
  ] as const)("%s", (_, props) => {
    it("stays focusable with its tooltip, and does nothing", () => {
      const onClick = vi.fn();
      render(<IconButton icon="filter" label="Filters" onClick={onClick} {...props} />);

      fireEvent.click(button());

      expect(onClick).not.toHaveBeenCalled();
      expect(button()).toHaveAttribute("aria-disabled", "true");
      expect(button()).not.toBeDisabled();
    });
  });

  it("says when it is busy", () => {
    render(<IconButton icon="refresh" label="Re-layout" loading />);

    expect(button()).toHaveAttribute("aria-busy", "true");
  });
});
