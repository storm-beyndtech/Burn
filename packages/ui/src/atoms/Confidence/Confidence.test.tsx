import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Confidence } from "./Confidence";

afterEach(cleanup);

const root = () => screen.getByTestId("confidence");
const steps = () => root().querySelectorAll("[data-on]").length;

describe("Confidence", () => {
  it.each([
    [0, "0.00", 0],
    [0.01, "0.01", 1],
    [0.25, "0.25", 1],
    [0.26, "0.26", 2],
    [0.29, "0.29", 2],
    [0.75, "0.75", 3],
    [0.999, "0.99", 4],
    [1, "1.00", 4],
  ])("shows %s as %s with %i of 4 steps", (value, text, filled) => {
    render(<Confidence value={value} />);

    expect(root()).toHaveTextContent(`Confidence ${text}`);
    expect(steps()).toBe(filled);
  });

  it.each(["high", "medium", "low"] as const)("keeps %s as the case's word", (word) => {
    render(<Confidence value={word} />);

    expect(root()).toHaveTextContent(`${word} confidence`);
    expect(root()).not.toHaveAttribute("data-empty");
    expect(root().querySelector("[aria-hidden]")).toBeNull();
  });

  it.each([null, Number.NaN, -0.1, 1.2])("says %s is not stated, and draws no bar", (value) => {
    render(<Confidence value={value} />);

    expect(root()).toHaveTextContent("Confidence not stated");
    expect(root()).toHaveAttribute("data-empty");
    expect(root().querySelector("[aria-hidden]")).toBeNull();
  });

  it("comes in two sizes", () => {
    const { rerender } = render(<Confidence value={0.5} />);
    const small = root().className;
    rerender(<Confidence value={0.5} size="md" />);

    expect(root().className).not.toBe(small);
  });
});
