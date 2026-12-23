import { describe, expect, it } from "vitest";
import { clockScale, createCaseClock, spanLabel } from "../src/projections/clock";

const T0 = Date.parse("2026-06-01T03:00:00Z");
const SECOND = 1000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** A burst of ten seconds, three days of nothing, then another ten seconds. */
const burst = (start: number) => Array.from({ length: 11 }, (_, at) => start + at * SECOND);
const TIMES = [...burst(T0), ...burst(T0 + 3 * DAY)];
const clock = createCaseClock(TIMES);
if (!clock) throw new Error("the times make a clock");

describe("createCaseClock", () => {
  it("is null when nothing is dated", () => {
    expect(createCaseClock([])).toBeNull();
    expect(createCaseClock([Number.NaN])).toBeNull();
  });

  it("gives a burst of seconds room, and folds a wait of days", () => {
    // On a linear axis each burst is four hundred-thousandths of the case.
    expect(clock.placeOf(T0 + 10 * SECOND)).toBeGreaterThan(0.25);
    const [wait] = clock.breaks;
    expect(clock.breaks).toHaveLength(1);
    expect(wait).toMatchObject({ start: T0 + 10 * SECOND, end: T0 + 3 * DAY, label: "3d" });
    expect((wait?.to ?? 0) - (wait?.from ?? 0)).toBeLessThan(0.5);
  });

  it("is exact at every moment, both ways", () => {
    for (const time of TIMES) expect(clock.timeAt(clock.placeOf(time))).toBe(time);
    expect(clock.placeOf(T0)).toBe(0);
    expect(clock.placeOf(clock.domain[1])).toBe(1);
  });

  it("never runs backwards", () => {
    let before = -1;
    for (let time = T0 - HOUR; time <= T0 + 3 * DAY + HOUR; time += HOUR / 2) {
      const place = clock.placeOf(time);
      expect(place).toBeGreaterThanOrEqual(before);
      before = place;
    }
    let time = 0;
    for (let place = 0; place <= 1; place += 0.01) {
      expect(clock.timeAt(place)).toBeGreaterThanOrEqual(time);
      time = clock.timeAt(place);
    }
  });

  it("holds times and places outside the case at its ends", () => {
    expect(clock.placeOf(T0 - DAY)).toBe(0);
    expect(clock.placeOf(T0 + 9 * DAY)).toBe(1);
    expect(clock.timeAt(-1)).toBe(T0);
    expect(clock.timeAt(2)).toBe(clock.domain[1]);
  });

  it("doesn't mind the order or repeats", () => {
    const again = createCaseClock([...TIMES].reverse().concat(TIMES));
    expect(again?.placeOf(T0 + 5 * SECOND)).toBe(clock.placeOf(T0 + 5 * SECOND));
  });

  it("holds a case with one moment", () => {
    const lone = createCaseClock([T0, T0]);
    expect(lone?.domain).toEqual([T0, T0]);
    expect(lone?.breaks).toEqual([]);
    expect(lone?.timeAt(0.5)).toBe(T0);
    expect(Number.isFinite(lone?.placeOf(T0))).toBe(true);
  });

  it("calls a wait a break only past half an hour", () => {
    const withWait = (wait: number) => createCaseClock([...burst(T0), T0 + 10 * SECOND + wait]);
    expect(withWait(HOUR / 2)?.breaks).toHaveLength(0);
    expect(withWait(HOUR / 2 + SECOND)?.breaks).toHaveLength(1);
  });

  it("keeps a steady case steady, and folds only what is long for it", () => {
    // A transfer every six hours for a hundred days, then a month of nothing, then one more.
    const steady = Array.from({ length: 400 }, (_, at) => T0 + at * 6 * HOUR);
    const end = steady[steady.length - 1] as number;
    const slow = createCaseClock([...steady, end + 30 * DAY]);
    expect(slow?.breaks.map((wait) => wait.label)).toEqual(["30d"]);
    expect(slow?.placeOf(steady[200] as number)).toBeCloseTo(0.5, 1);
  });
});

describe("spanLabel", () => {
  it("names a wait by its two largest units", () => {
    expect(spanLabel(45 * 60_000)).toBe("45m");
    expect(spanLabel(2 * HOUR + 5 * 60_000)).toBe("2h 5m");
    expect(spanLabel(3 * DAY + 4 * HOUR)).toBe("3d 4h");
    expect(spanLabel(HOUR - 1)).toBe("1h");
    expect(spanLabel(DAY - 1)).toBe("1d");
  });
});

describe("clockScale", () => {
  const scale = clockScale(clock, 600);

  it("places times over its width and gives them back", () => {
    expect(scale(T0)).toBe(0);
    expect(scale(clock.domain[1])).toBe(600);
    expect(scale.invert(scale(T0 + 4 * SECOND)).getTime()).toBe(T0 + 4 * SECOND);
  });

  it("spaces its ticks on screen and leaves the break to its label", () => {
    const [wait] = clock.breaks;
    const at = scale.ticks().map((tick) => scale(tick) / 600);
    expect(at.length).toBeGreaterThan(2);
    for (const place of at)
      expect(place > (wait?.from ?? 1) && place < (wait?.to ?? 0)).toBe(false);
  });

  it("reads the day where it changes, and seconds where a minute is shared", () => {
    const ticks = scale.ticks();
    const label = scale.tickFormat();
    expect(label(ticks[0] as Date)).toBe("06-01 03:00:00");
    expect(label(ticks[1] as Date)).toMatch(/^03:00:\d\d$/);
    expect(label(ticks[ticks.length - 1] as Date)).toMatch(/03:00:10$/);
  });

  it("draws fewer ticks when it is narrow", () => {
    expect(clockScale(clock, 150).ticks().length).toBeLessThanOrEqual(2);
  });
});
