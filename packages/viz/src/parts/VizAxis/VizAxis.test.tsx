// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { scaleLinear, scaleUtc } from "d3-scale";
import { afterEach, describe, expect, it } from "vitest";
import { VizAxis, type VizAxisProps } from "./VizAxis";

afterEach(cleanup);

const amounts = scaleLinear().domain([0, 100]).range([0, 500]);
const hours = scaleUtc()
  .domain([Date.parse("2026-08-24T20:00:00Z"), Date.parse("2026-08-24T22:00:00Z")])
  .range([0, 600]);

const axis = <T extends number | Date>(props: VizAxisProps<T>) =>
  render(
    <svg aria-label="chart">
      <VizAxis {...props} />
    </svg>,
  );

const ticks = () => screen.getAllByTestId("viz-axis-tick");
const labels = () => ticks().map((tick) => tick.textContent);

describe("VizAxis", () => {
  describe("scale", () => {
    it("places a tick at each of the scale's values", () => {
      axis({ scale: amounts, orientation: "bottom" });

      expect(labels()).toEqual(["0", "20", "40", "60", "80", "100"]);
      expect(ticks()[1]).toHaveAttribute("transform", "translate(100,0)");
    });

    it("reads a time scale in its own format", () => {
      axis({ scale: hours, orientation: "bottom" });

      expect(labels()).toContain("09 PM");
    });
  });

  describe("orientation", () => {
    it.each([
      ["bottom", "middle"],
      ["top", "middle"],
      ["left", "end"],
      ["right", "start"],
    ] as const)("%s anchors its labels %s", (orientation, anchor) => {
      axis({ scale: amounts, orientation });

      expect(screen.getByTestId("viz-axis")).toHaveAttribute("text-anchor", anchor);
      expect(screen.getByTestId("viz-axis")).toHaveAttribute("data-orientation", orientation);
    });

    it("lays a left axis down the chart", () => {
      axis({ scale: amounts, orientation: "left" });

      expect(ticks()[1]).toHaveAttribute("transform", "translate(0,100)");
    });
  });

  describe("format", () => {
    it("replaces the scale's own", () => {
      axis({ scale: amounts, orientation: "bottom", format: (value) => `${value}%` });

      expect(labels()[1]).toBe("20%");
    });
  });
});
