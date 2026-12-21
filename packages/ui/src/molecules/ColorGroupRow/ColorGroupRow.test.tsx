import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "../../atoms/Tooltip";
import { ColorGroupRow, type ColorGroupRowProps } from "./ColorGroupRow";

afterEach(cleanup);

const row = (props: Partial<ColorGroupRowProps> = {}) =>
  render(
    <TooltipProvider>
      <ColorGroupRow
        query="kind:wallet label:exit"
        token="vizGroup3"
        onChange={() => {}}
        onMove={() => {}}
        onRemove={() => {}}
        {...props}
      />
    </TooltipProvider>,
  );

const field = () => screen.getByRole("textbox", { name: "Colour group query" });

describe("ColorGroupRow", () => {
  describe("query", () => {
    it("fills the field", () => {
      row();

      expect(field()).toHaveValue("kind:wallet label:exit");
    });
  });

  describe("token", () => {
    it("colours the swatch", () => {
      row();

      expect(screen.getByTestId("swatch")).toHaveAttribute("data-token", "vizGroup3");
    });
  });

  describe("onChange", () => {
    it("gets the new query text", () => {
      const onChange = vi.fn();
      row({ onChange });

      fireEvent.change(field(), { target: { value: "kind:tx" } });

      expect(onChange).toHaveBeenCalledWith("kind:tx");
    });
  });

  describe("onMove", () => {
    it.each([
      ["Move up", "up"],
      ["Move down", "down"],
    ])("%s moves %s", (name, direction) => {
      const onMove = vi.fn();
      row({ onMove });

      fireEvent.click(screen.getByRole("button", { name }));

      expect(onMove).toHaveBeenCalledWith(direction);
    });
  });

  describe("onRemove", () => {
    it("runs from the remove button", () => {
      const onRemove = vi.fn();
      row({ onRemove });

      fireEvent.click(screen.getByRole("button", { name: "Remove colour group" }));

      expect(onRemove).toHaveBeenCalledTimes(1);
    });
  });

  describe("error", () => {
    it("is shown, marks the field invalid and describes it", () => {
      row({ error: 'Unknown key "colour"' });

      expect(field()).toHaveAttribute("aria-invalid", "true");
      expect(field()).toHaveAccessibleDescription('Unknown key "colour"');
    });

    it("is absent by default", () => {
      row();

      expect(field()).not.toHaveAttribute("aria-invalid", "true");
      expect(screen.getByTestId("color-group-row")).not.toHaveAttribute("data-invalid");
    });
  });
});
