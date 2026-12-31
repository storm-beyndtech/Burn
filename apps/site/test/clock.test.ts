import { describe, expect, it } from "vitest";
import { clock } from "../build/case.ts";
import { elapsed, moment } from "../src/clock.ts";

const at = (label: string, time: string) => ({ label, at: time });
const made = {
  title: "Made up",
  from: at("In", "2026-01-01T23:59:00Z"),
  mark: at("Middle", "2026-01-02T00:14:00Z"),
  to: at("Out", "2026-01-02T00:59:00Z"),
  caption: "UTC",
};

describe("the case's clock", () => {
  it("shows the day only when the case crosses one", () => {
    const time = Date.parse("2026-01-02T03:04:05Z");
    expect(moment(time, false)).toBe("03:04:05");
    expect(moment(time, true)).toBe("2 Jan 03:04:05");
  });

  it("counts in seconds up to an hour, then in hours", () => {
    expect(elapsed(225_000)).toBe("225 s");
    expect(elapsed(221_290_000)).toBe("61.47 h");
  });

  it("draws the middle moment to scale and holds the recorded times", () => {
    const html = clock(made);
    expect(html).toContain("--at:25.00%");
    expect(html).toContain('<time datetime="2026-01-02T00:59:00Z">2 Jan 00:59:00</time>');
    expect(html).toContain("1.00 h");
  });

  it("refuses moments out of order", () => {
    expect(() => clock({ ...made, mark: at("Late", "2026-01-03T00:00:00Z") })).toThrow("order");
  });
});
