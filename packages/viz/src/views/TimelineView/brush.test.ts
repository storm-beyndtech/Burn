import { describe, expect, it } from "vitest";
import { BRUSH_MIN_PX, onPlot, pressSpan, release } from "./brush";

// A 500px plot over 1,000ms: one px is two ms.
const timeAt = (x: number) => 10_000 + x * 2;

describe("brush", () => {
  it("treats a press that barely moves as a click on the clock, where it went down", () => {
    expect(release({ from: 120, to: 120 }, 500, timeAt)).toEqual({ kind: "seek", time: 10_240 });
    expect(release({ from: 120, to: 120 + BRUSH_MIN_PX - 1 }, 500, timeAt)).toEqual({
      kind: "seek",
      time: 10_240,
    });
  });

  it("turns a drag into a window, earlier end first, whichever way it went", () => {
    const forward = release({ from: 100, to: 300 }, 500, timeAt);
    const back = release({ from: 300, to: 100 }, 500, timeAt);
    expect(forward).toEqual({ kind: "window", window: [10_200, 10_600] });
    expect(back).toEqual(forward);
    expect(release({ from: 100, to: 100 + BRUSH_MIN_PX }, 500, timeAt).kind).toBe("window");
  });

  it("keeps both ends inside the case, wherever the pointer went", () => {
    expect(release({ from: -50, to: 900 }, 500, timeAt)).toEqual({
      kind: "window",
      window: [10_000, 11_000],
    });
    // Dragged off one edge and back past it: only what's left on the plot counts.
    expect(release({ from: -40, to: -10 }, 500, timeAt)).toEqual({ kind: "seek", time: 10_000 });
  });

  it("takes its own click threshold", () => {
    expect(release({ from: 0, to: 9 }, 500, timeAt, 10).kind).toBe("seek");
  });

  it("draws the press left to right, and holds a pointer on the plot", () => {
    expect(pressSpan({ from: 300, to: 100 })).toEqual({ x: 100, width: 200 });
    expect(pressSpan({ from: 100, to: 100 })).toEqual({ x: 100, width: 0 });
    expect(onPlot(-5, 500)).toBe(0);
    expect(onPlot(505, 500)).toBe(500);
    expect(onPlot(250, 500)).toBe(250);
  });
});
