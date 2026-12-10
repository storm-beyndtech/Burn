import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StatusBarItem } from "./StatusBarItem";

afterEach(cleanup);

const item = () => screen.getByTestId("status-bar-item");

describe("StatusBarItem", () => {
  describe("children", () => {
    it("shows the text", () => {
      render(<StatusBarItem>1,204 entities</StatusBarItem>);

      expect(item()).toHaveTextContent("1,204 entities");
    });
  });

  describe("icon", () => {
    it("draws the named icon small and hidden, before the text", () => {
      render(<StatusBarItem icon="theme">Burn Dark</StatusBarItem>);

      const icon = screen.getByTestId("icon");
      expect(icon).toHaveAttribute("data-icon", "theme");
      expect(icon).toHaveAttribute("aria-hidden", "true");
      expect(item().firstElementChild).toBe(icon);
    });

    it("draws no icon when none is named", () => {
      render(<StatusBarItem>Burn Dark</StatusBarItem>);

      expect(screen.queryByTestId("icon")).toBeNull();
    });
  });

  describe("onClick", () => {
    it("makes the item a button named by its text, and calls back on click", () => {
      const onClick = vi.fn();
      render(
        <StatusBarItem icon="theme" onClick={onClick}>
          Burn Dark
        </StatusBarItem>,
      );

      const button = screen.getByRole("button", { name: "Burn Dark" });
      expect(button).toBe(item());
      expect(button).toHaveAttribute("type", "button");
      fireEvent.click(button);
      expect(onClick).toHaveBeenCalledOnce();
    });

    it("leaves a read-out with no click out of the tab order", () => {
      render(<StatusBarItem>1,204 entities</StatusBarItem>);

      expect(item().tagName).toBe("SPAN");
      expect(screen.queryByRole("button")).toBeNull();
    });

    it("passes menu state through, which holds the pressed look", () => {
      render(
        <StatusBarItem onClick={() => {}} aria-haspopup="listbox" aria-expanded>
          Burn Dark
        </StatusBarItem>,
      );

      expect(item()).toHaveAttribute("aria-expanded", "true");
    });
  });

  describe("tooltip", () => {
    it("opens on focus for a clickable item", () => {
      render(
        <StatusBarItem onClick={() => {}} tooltip="Change theme">
          Burn Dark
        </StatusBarItem>,
      );

      act(() => item().focus());

      expect(screen.getByRole("tooltip")).toHaveTextContent("Change theme");
    });

    it("renders no tooltip when none is given", () => {
      render(<StatusBarItem onClick={() => {}}>Burn Dark</StatusBarItem>);

      act(() => item().focus());

      expect(screen.queryByRole("tooltip")).toBeNull();
    });
  });

  it("keeps a passed class alongside its own", () => {
    render(<StatusBarItem className="extra">Burn Dark</StatusBarItem>);

    expect(item()).toHaveClass("extra");
    expect(item().className).not.toBe("extra");
  });
});
