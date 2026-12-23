// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { TooltipProvider } from "@burn/ui";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createCaseClock } from "../../projections/clock";
import { Scrubber, type ScrubberProps } from "./Scrubber";

afterEach(cleanup);

const T0 = Date.parse("2026-08-24T20:00:00Z");
const T1 = Date.parse("2026-08-24T22:00:00Z");
const STEP = (T1 - T0) / 100;

const scrubber = (props: Partial<ScrubberProps> = {}) => {
  const onChange = vi.fn();
  render(
    <TooltipProvider>
      <Scrubber
        domain={[T0, T1]}
        value={T0 + 50 * STEP}
        playing={false}
        onChange={onChange}
        {...props}
      />
    </TooltipProvider>,
  );
  return onChange;
};

const clock = () => screen.getByRole("slider", { name: "Case clock" });

describe("Scrubber", () => {
  describe("domain", () => {
    it("bounds the clock", () => {
      scrubber();

      expect(clock()).toHaveAttribute("aria-valuemin", String(T0));
      expect(clock()).toHaveAttribute("aria-valuemax", String(T1));
    });
  });

  describe("value", () => {
    it("places the cursor and reads out in the replay's clock form", () => {
      scrubber();

      expect(clock()).toHaveAttribute("aria-valuenow", String(T0 + 50 * STEP));
      expect(clock()).toHaveAttribute("aria-valuetext", "2026-08-24 21:00:00 UTC");
      expect(screen.getByTestId("timestamp")).toHaveTextContent("08-24 21:00:00 UTC");
    });

    it("is held inside the domain", () => {
      scrubber({ value: T1 + 1_000_000 });

      expect(clock()).toHaveAttribute("aria-valuenow", String(T1));
    });
  });

  describe("clock", () => {
    // Ten seconds, a two-hour wait, ten seconds.
    const elastic = createCaseClock([T0, T0 + 10_000, T1 - 10_000, T1]);
    if (!elastic) throw new Error("the times make a clock");

    it("hatches each folded wait where it stands, named by its length", () => {
      scrubber({ clock: elastic });

      const [wait] = elastic.breaks;
      const band = screen.getByTestId("scrubber-break");
      expect(band).toHaveAttribute("title", "2h with nothing on record");
      expect(Number.parseFloat(band.style.left)).toBeCloseTo((wait?.from ?? 0) * 100, 3);
    });

    it("steps along the clock, not the calendar", () => {
      const onChange = scrubber({ clock: elastic, value: T0 });

      fireEvent.keyDown(clock(), { key: "ArrowRight" });
      expect(onChange).toHaveBeenLastCalledWith({ value: elastic.timeAt(0.01), playing: false });
      expect(elastic.timeAt(0.01)).toBeLessThan(T0 + 2_000);
    });

    it("hatches nothing without one", () => {
      scrubber();

      expect(screen.queryByTestId("scrubber-break")).not.toBeInTheDocument();
    });
  });

  describe("playing", () => {
    it("play starts the replay from the cursor", () => {
      const onChange = scrubber();

      fireEvent.click(screen.getByRole("button", { name: "Play replay" }));

      expect(onChange).toHaveBeenCalledWith({ value: T0 + 50 * STEP, playing: true });
    });

    it("pause stops it", () => {
      const onChange = scrubber({ playing: true });

      fireEvent.click(screen.getByRole("button", { name: "Pause replay" }));

      expect(onChange).toHaveBeenCalledWith({ value: T0 + 50 * STEP, playing: false });
    });

    it("play at the end starts again from the beginning", () => {
      const onChange = scrubber({ value: T1 });

      fireEvent.click(screen.getByRole("button", { name: "Play replay" }));

      expect(onChange).toHaveBeenCalledWith({ value: T0, playing: true });
    });
  });

  describe("onChange", () => {
    it("step moves a hundredth and stops play", () => {
      const onChange = scrubber({ playing: true });

      fireEvent.click(screen.getByRole("button", { name: "Step forward" }));

      expect(onChange).toHaveBeenCalledWith({ value: T0 + 51 * STEP, playing: false });
    });

    it.each([
      ["ArrowRight", false, T0 + 51 * STEP],
      ["ArrowLeft", false, T0 + 49 * STEP],
      ["ArrowRight", true, T0 + 60 * STEP],
      ["PageDown", false, T0 + 40 * STEP],
      ["Home", false, T0],
      ["End", false, T1],
    ])("%s (shift %s) moves the cursor", (key, shiftKey, value) => {
      const onChange = scrubber();

      fireEvent.keyDown(clock(), { key, shiftKey });

      expect(onChange).toHaveBeenCalledWith({ value, playing: false });
    });

    it("a press on the clock jumps the cursor there", () => {
      const onChange = scrubber();
      vi.spyOn(clock(), "getBoundingClientRect").mockReturnValue({
        left: 100,
        width: 400,
      } as DOMRect);

      fireEvent.pointerDown(clock(), { clientX: 200, pointerId: 1 });

      expect(onChange).toHaveBeenCalledWith({ value: T0 + 25 * STEP, playing: false });
      expect(clock()).toHaveAttribute("data-active");
    });
  });

  describe("disabled", () => {
    it("ignores keys and presses, and leaves the tab order", () => {
      const onChange = scrubber({ disabled: true });

      fireEvent.keyDown(clock(), { key: "End" });
      fireEvent.pointerDown(clock(), { clientX: 0, pointerId: 1 });
      fireEvent.click(screen.getByRole("button", { name: "Play replay" }));

      expect(onChange).not.toHaveBeenCalled();
      expect(clock()).toHaveAttribute("tabindex", "-1");
      expect(clock()).toHaveAttribute("aria-disabled", "true");
    });
  });
});
