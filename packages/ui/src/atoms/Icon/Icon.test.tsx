import "@testing-library/jest-dom/vitest";
import { iconNames } from "@burn/icons";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Icon } from "./Icon";

afterEach(cleanup);

const icon = () => screen.getByTestId("icon");
const svg = () => icon().querySelector("svg");

describe("Icon", () => {
  describe("name", () => {
    it("draws the registry's glyph for the role", () => {
      render(<Icon name="search" />);

      expect(icon()).toHaveAttribute("data-icon", "search");
      expect(svg()).toHaveClass("lucide-search");
    });

    it.each([...iconNames])("draws %s", (name) => {
      render(<Icon name={name} />);

      expect(svg()).not.toBeNull();
    });
  });

  describe("size", () => {
    it.each([
      ["sm", "14"],
      ["md", "16"],
      ["lg", "20"],
    ] as const)("draws %s at %spx", (size, pixels) => {
      render(<Icon name="search" size={size} />);

      expect(svg()).toHaveAttribute("width", pixels);
      expect(icon().className).toMatch(new RegExp(`_${size}_`));
    });

    it("is md by default", () => {
      render(<Icon name="search" />);

      expect(svg()).toHaveAttribute("width", "16");
    });
  });

  describe("tone", () => {
    it("is default by default", () => {
      render(<Icon name="search" />);

      expect(icon().className).toMatch(/_default_/);
    });

    it.each(["active", "faint", "accent", "danger", "warning", "success", "info"] as const)(
      "applies %s",
      (tone) => {
        render(<Icon name="search" tone={tone} />);

        expect(icon().className).toMatch(new RegExp(`_${tone}_`));
      },
    );
  });

  describe("label", () => {
    it("hides a decorative icon", () => {
      render(<Icon name="search" />);

      expect(icon()).toHaveAttribute("aria-hidden", "true");
      expect(screen.queryByRole("img")).toBeNull();
    });

    it("names an icon that carries meaning", () => {
      render(<Icon name="warning" label="Unverified receipt" />);

      expect(screen.getByRole("img", { name: "Unverified receipt" })).toBe(icon());
      expect(icon()).not.toHaveAttribute("aria-hidden");
    });
  });
});
