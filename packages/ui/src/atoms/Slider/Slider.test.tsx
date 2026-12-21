import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Slider } from "./Slider";

beforeAll(() => {
  // jsdom has no ResizeObserver; Radix Slider measures its thumbs with it.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(cleanup);

const thumbs = () => screen.getAllByRole("slider");
const shown = () => screen.getByTestId("slider-value");

describe("Slider", () => {
  describe("value", () => {
    it("one number gives one thumb", () => {
      render(<Slider value={0.6} min={0} max={1} onChange={() => {}} label="Confidence" />);

      expect(thumbs()).toHaveLength(1);
      expect(thumbs()[0]).toHaveAttribute("aria-valuenow", "0.6");
    });

    it("a pair gives a range with two thumbs", () => {
      render(<Slider value={[0.2, 0.8]} min={0} max={1} onChange={() => {}} label="Confidence" />);

      expect(thumbs().map((thumb) => thumb.getAttribute("aria-valuenow"))).toEqual(["0.2", "0.8"]);
      expect(shown()).toHaveTextContent("0.20 – 0.80");
    });
  });

  describe("min and max", () => {
    it("bound the thumbs", () => {
      render(<Slider value={5} min={2} max={9} step={1} onChange={() => {}} label="Depth" />);

      expect(thumbs()[0]).toHaveAttribute("aria-valuemin", "2");
      expect(thumbs()[0]).toHaveAttribute("aria-valuemax", "9");
    });
  });

  describe("step and onChange", () => {
    it("a key moves one step and reports a number", () => {
      const onChange = vi.fn();
      render(<Slider value={5} min={0} max={10} step={1} onChange={onChange} label="Depth" />);

      fireEvent.keyDown(thumbs()[0] as HTMLElement, { key: "ArrowRight" });

      expect(onChange).toHaveBeenCalledWith(6);
    });

    it("the default step is 0.01", () => {
      const onChange = vi.fn();
      render(<Slider value={0.5} min={0} max={1} onChange={onChange} label="Confidence" />);

      fireEvent.keyDown(thumbs()[0] as HTMLElement, { key: "ArrowLeft" });

      expect(onChange).toHaveBeenCalledWith(0.49);
    });

    it("a range reports the pair", () => {
      const onChange = vi.fn();
      render(<Slider value={[2, 8]} min={0} max={10} step={1} onChange={onChange} label="Hours" />);

      const high = thumbs()[1] as HTMLElement;
      high.focus();
      fireEvent.keyDown(high, { key: "ArrowLeft" });

      expect(onChange).toHaveBeenCalledWith([2, 7]);
    });
  });

  describe("label", () => {
    it("is shown and names the thumb", () => {
      render(<Slider value={0.6} min={0} max={1} onChange={() => {}} label="Confidence" />);

      expect(screen.getByText("Confidence")).toBeInTheDocument();
      expect(screen.getByRole("slider", { name: "Confidence" })).toBeInTheDocument();
    });

    it("names each end of a range", () => {
      render(<Slider value={[1, 2]} min={0} max={3} onChange={() => {}} label="Hours" />);

      expect(screen.getByRole("slider", { name: "Hours from" })).toBeInTheDocument();
      expect(screen.getByRole("slider", { name: "Hours to" })).toBeInTheDocument();
    });
  });

  describe("format", () => {
    it("is two decimals by default", () => {
      render(<Slider value={0.6} min={0} max={1} onChange={() => {}} label="Confidence" />);

      expect(shown()).toHaveTextContent("0.60");
    });

    it("reads the value its own way", () => {
      render(
        <Slider
          value={0.6}
          min={0}
          max={1}
          onChange={() => {}}
          label="Confidence"
          format={(value) => `${Math.round(value * 100)}%`}
        />,
      );

      expect(shown()).toHaveTextContent("60%");
    });
  });

  describe("states", () => {
    it("is active while a key is down", () => {
      render(<Slider value={5} min={0} max={10} step={1} onChange={() => {}} label="Depth" />);
      const thumb = thumbs()[0] as HTMLElement;
      const control = screen
        .getByTestId("slider")
        .querySelector("[data-orientation]") as HTMLElement;

      fireEvent.keyDown(thumb, { key: "ArrowRight" });
      expect(control).toHaveAttribute("data-active");

      fireEvent.keyUp(thumb, { key: "ArrowRight" });
      expect(control).not.toHaveAttribute("data-active");
    });

    it("disabled does not move", () => {
      const onChange = vi.fn();
      render(
        <Slider value={5} min={0} max={10} step={1} onChange={onChange} label="Depth" disabled />,
      );

      fireEvent.keyDown(thumbs()[0] as HTMLElement, { key: "ArrowRight" });

      expect(onChange).not.toHaveBeenCalled();
      expect(screen.getByTestId("slider")).toHaveAttribute("data-disabled");
    });
  });
});
