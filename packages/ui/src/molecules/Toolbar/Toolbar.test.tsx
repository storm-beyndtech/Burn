import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { IconButton } from "../../atoms/IconButton";
import { TooltipProvider } from "../../atoms/Tooltip";
import { Toolbar, ToolbarGroup } from "./Toolbar";

afterEach(cleanup);

function MapTools() {
  return (
    <TooltipProvider>
      <Toolbar label="Map">
        <ToolbarGroup>
          <IconButton icon="filter" label="Filters" />
          <IconButton icon="search" label="Search" />
        </ToolbarGroup>
        <ToolbarGroup>
          <IconButton icon="refresh" label="Re-layout" />
        </ToolbarGroup>
      </Toolbar>
    </TooltipProvider>
  );
}

const button = (name: string) => screen.getByRole("button", { name });

describe("Toolbar", () => {
  describe("label", () => {
    it("names the toolbar", () => {
      render(<MapTools />);

      expect(screen.getByRole("toolbar", { name: "Map" })).toHaveAttribute(
        "aria-orientation",
        "horizontal",
      );
    });
  });

  describe("children", () => {
    it("are groups with a separator between each", () => {
      render(<MapTools />);

      expect(screen.getAllByRole("group")).toHaveLength(2);
      expect(screen.getAllByRole("separator")).toHaveLength(1);
    });
  });

  describe("roving focus", () => {
    it("has one tab stop, the first button", () => {
      render(<MapTools />);

      expect(button("Filters")).toHaveAttribute("tabindex", "0");
      expect(button("Search")).toHaveAttribute("tabindex", "-1");
      expect(button("Re-layout")).toHaveAttribute("tabindex", "-1");
    });

    it("arrows move across groups and wrap", () => {
      render(<MapTools />);
      button("Filters").focus();

      fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowRight" });
      expect(button("Search")).toHaveFocus();
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowRight" });
      expect(button("Re-layout")).toHaveFocus();
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowRight" });
      expect(button("Filters")).toHaveFocus();
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowLeft" });
      expect(button("Re-layout")).toHaveFocus();
    });

    it("Home and End go to the ends", () => {
      render(<MapTools />);
      button("Search").focus();

      fireEvent.keyDown(document.activeElement as HTMLElement, { key: "End" });
      expect(button("Re-layout")).toHaveFocus();
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Home" });
      expect(button("Filters")).toHaveFocus();
    });

    it("the focused button becomes the tab stop", () => {
      render(<MapTools />);

      button("Re-layout").focus();

      expect(button("Re-layout")).toHaveAttribute("tabindex", "0");
      expect(button("Filters")).toHaveAttribute("tabindex", "-1");
    });

    it("leaves other keys alone", () => {
      render(<MapTools />);
      button("Filters").focus();

      fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowDown" });

      expect(button("Filters")).toHaveFocus();
    });
  });
});
