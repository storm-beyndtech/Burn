import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Text } from "./Text";

afterEach(cleanup);

const classOf = () => screen.getByTestId("text").className;

describe("Text", () => {
  describe("size", () => {
    it.each(["xs", "sm", "md", "lg", "h2", "h1"] as const)("applies the %s step", (size) => {
      render(<Text size={size}>Label</Text>);

      // CSS module classes are hashed as _<name>_<hash>.
      expect(classOf()).toMatch(new RegExp(`_${size}_`));
    });
  });

  describe("weight", () => {
    it("is regular by default", () => {
      render(<Text size="md">Label</Text>);

      expect(classOf()).toMatch(/regular/);
    });

    it("applies semibold", () => {
      render(
        <Text size="md" weight="semibold">
          Label
        </Text>,
      );

      expect(classOf()).toMatch(/semibold/);
    });
  });

  describe("tone", () => {
    it("is default by default", () => {
      render(<Text size="md">Label</Text>);

      expect(classOf()).toMatch(/default/);
    });

    it.each(["muted", "faint", "accent", "danger", "success"] as const)("applies %s", (tone) => {
      render(
        <Text size="md" tone={tone}>
          Label
        </Text>,
      );

      expect(classOf()).toMatch(new RegExp(tone));
    });
  });

  describe("truncate", () => {
    it("is off by default", () => {
      render(<Text size="md">Label</Text>);

      expect(classOf()).not.toMatch(/truncate/);
    });

    it("truncates to one line when set", () => {
      render(
        <Text size="md" truncate>
          A long label
        </Text>,
      );

      expect(classOf()).toMatch(/truncate/);
    });
  });

  describe("as", () => {
    it("renders a span by default", () => {
      render(<Text size="md">Label</Text>);

      expect(screen.getByTestId("text").tagName).toBe("SPAN");
    });

    it("renders the given element with its role", () => {
      render(
        <Text size="h1" as="h1">
          Case KYLIE-2026-001
        </Text>,
      );

      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Case KYLIE-2026-001");
    });
  });
});
