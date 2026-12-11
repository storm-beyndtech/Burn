import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThemeOption, type ThemeOptionProps } from "./ThemeOption";

afterEach(cleanup);

const base: ThemeOptionProps = {
  themeId: "rugburn-light",
  name: "Rugburn Light",
  polarity: "light",
  swatches: ["surface0", "surface1", "text", "accent", "ember"],
};

const row = () => screen.getByTestId("theme-option");
const strip = () => row().querySelector("[data-theme-scope]");

describe("ThemeOption", () => {
  it("is an option in a listbox", () => {
    render(
      <div role="listbox" aria-label="Themes">
        <ThemeOption {...base} />
      </div>,
    );

    expect(screen.getByRole("option", { name: /Rugburn Light/ })).toBe(row());
  });

  describe("themeId", () => {
    it("scopes the swatch strip to the theme, for the picker to colour", () => {
      render(<ThemeOption {...base} />);

      expect(strip()).toHaveAttribute("data-theme-scope", "rugburn-light");
      expect(row()).toHaveAttribute("data-theme-id", "rugburn-light");
    });
  });

  describe("name", () => {
    it("shows the theme's name", () => {
      render(<ThemeOption {...base} />);

      expect(row()).toHaveTextContent("Rugburn Light");
    });
  });

  describe("polarity", () => {
    it.each([
      ["dark", "Dark"],
      ["light", "Light"],
    ] as const)("says %s as %s", (polarity, words) => {
      render(<ThemeOption {...base} polarity={polarity} />);

      expect(screen.getAllByTestId("text").at(-1)).toHaveTextContent(words);
    });
  });

  describe("swatches", () => {
    it("samples each token in order, hidden from assistive tech", () => {
      render(<ThemeOption {...base} />);

      const tokens = screen.getAllByTestId("swatch").map((swatch) => swatch.dataset.token);
      expect(tokens).toEqual(base.swatches);
      expect(strip()).toHaveAttribute("aria-hidden", "true");
    });
  });

  describe("selected", () => {
    it("is not selected by default", () => {
      render(<ThemeOption {...base} />);

      expect(row()).toHaveAttribute("aria-selected", "false");
    });

    it("marks the theme in use", () => {
      render(<ThemeOption {...base} selected />);

      expect(row()).toHaveAttribute("aria-selected", "true");
    });
  });

  it("can take focus without joining the tab order", () => {
    render(<ThemeOption {...base} />);

    expect(row()).toHaveAttribute("tabindex", "-1");
  });

  it("passes the picker's focus and click handling through", () => {
    const onClick = vi.fn();
    render(<ThemeOption {...base} tabIndex={-1} id="theme-rugburn-light" onClick={onClick} />);

    fireEvent.click(row());
    expect(onClick).toHaveBeenCalledOnce();
    expect(row()).toHaveAttribute("tabindex", "-1");
    expect(row()).toHaveAttribute("id", "theme-rugburn-light");
  });
});
