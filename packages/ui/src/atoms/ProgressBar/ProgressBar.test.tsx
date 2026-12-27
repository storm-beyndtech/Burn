import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ProgressBar } from "./ProgressBar";

afterEach(cleanup);

const bar = () => screen.getByRole("progressbar", { name: "Reading the chain" });
const show = (value?: number) =>
  render(<ProgressBar label="Reading the chain" {...(value !== undefined && { value })} />);

describe("ProgressBar", () => {
  it("says how much is done, in hundredths", () => {
    show(0.4);
    expect(bar()).toHaveAttribute("aria-valuenow", "40");
    expect(bar()).toHaveAttribute("aria-valuemax", "100");
    expect(bar().style.getPropertyValue("--done")).toBe("0.4");
  });

  it("never says done before it is", () => {
    show(0.999);
    expect(bar()).toHaveAttribute("aria-valuenow", "99");
    expect(bar()).toHaveAttribute("data-state", "default");
    cleanup();
    show(1);
    expect(bar()).toHaveAttribute("data-state", "complete");
  });

  it.each([
    [-1, "0"],
    [7, "100"],
  ])("keeps %s inside the bar", (value, now) => {
    show(value);
    expect(bar()).toHaveAttribute("aria-valuenow", now);
  });

  it.each([undefined, Number.NaN])(
    "with %s, gives no amount and only says it is working",
    (value) => {
      show(value);
      expect(bar()).not.toHaveAttribute("aria-valuenow");
      expect(bar()).toHaveAttribute("data-state", "loading");
    },
  );
});
