/**
 * BW-06-26: the case's elastic clock, ported from the replay's (rugburn-client
 * `workstation-view.ts` at `33d4a49`). A case is bursts of seconds between waits of days, and on a
 * linear axis every burst is one pixel. Here each step between two moments gets room by the log of
 * its length, so a burst opens up and a long wait folds into a marked break. The Scrubber, the
 * timeline and Play all place time with it.
 *
 * Where the replay counts a step in seconds, this counts it in the case's own beat: the median step,
 * and never less than a second. KYLIE's beat is a burst's, so it reads as it does in the replay. A
 * case that trades every few hours keeps its shape, and only what is long for that case folds.
 *
 * A place is a share of the clock, 0 at the first moment and 1 at the last. Inside a step, time
 * runs evenly, so every moment is placed exactly and any place gives a real time back.
 */
export interface ClockBreak {
  /** Its places on the clock. */
  from: number;
  to: number;
  /** The times it folds, in milliseconds since the epoch. */
  start: number;
  end: number;
  /** How long it is: `3d 4h`, `2h 5m`, `45m`. */
  label: string;
}

export interface CaseClock {
  /** The first and last moment, in milliseconds since the epoch. */
  readonly domain: readonly [number, number];
  /** Every wait longer than BREAK_MS and BREAK_BEATS beats, in order. */
  readonly breaks: readonly ClockBreak[];
  /** Where a time stands, 0 to 1; a time outside the case stands at the nearer end. */
  placeOf(time: number): number;
  /** The time at a place. */
  timeAt(place: number): number;
}

/** The replay's rule: a wait over half an hour is a break. */
export const BREAK_MS = 1_800_000;
/** And here, one that is also this many times the case's beat. */
export const BREAK_BEATS = 12;

const MINUTE = 60_000;
/** `3d 4h`, `2h 5m`, `45m`: rounded once, so no part reads 60m or 24h. */
export function spanLabel(ms: number): string {
  const minutes = Math.round(ms / MINUTE);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return rest > 0 ? `${hours}h ${rest}m` : `${hours}h`;
  return `${rest}m`;
}

/** The last index of `sorted` holding a value at or below `value`; -1 when all are above. */
function lastAtOrBelow(sorted: ArrayLike<number>, value: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((sorted[middle] as number) <= value) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

/** The clock of a case whose events fall at `times`; null when none is dated. */
export function createCaseClock(times: Iterable<number>): CaseClock | null {
  const distinct = new Set<number>();
  for (const time of times) if (Number.isFinite(time)) distinct.add(time);
  const moments = Float64Array.from(distinct).sort();
  const last = moments.length - 1;
  if (last < 0) return null;

  const steps = Float64Array.from(
    { length: last },
    (_, at) => (moments[at + 1] as number) - (moments[at] as number),
  ).sort();
  const beat = Math.max(1000, steps[last >> 1] ?? 0);
  const places = new Float64Array(moments.length);
  for (let at = 1; at <= last; at++) {
    const beats = ((moments[at] as number) - (moments[at - 1] as number)) / beat;
    places[at] = (places[at - 1] as number) + Math.log1p(beats);
  }
  const total = places[last] as number;
  if (total > 0) for (let at = 1; at <= last; at++) places[at] = (places[at] as number) / total;
  if (last > 0) places[last] = 1;

  const breaks: ClockBreak[] = [];
  for (let at = 1; at <= last; at++) {
    const start = moments[at - 1] as number;
    const end = moments[at] as number;
    if (end - start <= Math.max(BREAK_MS, BREAK_BEATS * beat)) continue;
    breaks.push({
      from: places[at - 1] as number,
      to: places[at] as number,
      start,
      end,
      label: spanLabel(end - start),
    });
  }

  /** From one scale to the other: exact at each moment, even between two. */
  const convert = (from: Float64Array, to: Float64Array, value: number) => {
    const at = lastAtOrBelow(from, value);
    if (at < 0) return to[0] as number;
    if (at >= last) return to[last] as number;
    const low = from[at] as number;
    const share = (value - low) / ((from[at + 1] as number) - low);
    const start = to[at] as number;
    return start + share * ((to[at + 1] as number) - start);
  };

  return {
    domain: [moments[0] as number, moments[last] as number],
    breaks,
    placeOf: (time) => convert(moments, places, time),
    timeAt: (place) => convert(places, moments, place),
  };
}

/** What VizAxis and the timeline need to place time over `width` px of the clock. */
export interface ClockScale {
  (time: number | Date): number;
  invert(x: number): Date;
  range(): number[];
  ticks(count?: number): Date[];
  tickFormat(count?: number): (time: Date) => string;
}

const iso = (time: number) => new Date(time).toISOString();
/** The least room a tick's label takes, so labels never touch: `06-01 03:00:12` in Mono. */
const TICK_PX = 96;

/**
 * The clock over `width` px. Its ticks are evenly spaced on screen, not in time, and none stands
 * in a break, whose own label names the wait. A tick reads the day when it differs from the tick
 * before, and seconds when it shares a minute with a neighbour.
 */
export function clockScale(clock: CaseClock, width: number): ClockScale {
  const place = (time: number | Date) => clock.placeOf(Number(time)) * width;
  const ticks = (count = 6) => {
    const most = Math.max(1, Math.min(count, Math.floor(width / TICK_PX)));
    const times: Date[] = [];
    for (let at = 0; at <= most; at++) {
      const share = at / most;
      if (clock.breaks.some((wait) => share > wait.from && share < wait.to)) continue;
      // Whole seconds, as the case's times are read; the clock's ends stay exact.
      const time = clock.timeAt(share);
      const whole = at === 0 || at === most ? time : Math.round(time / 1000) * 1000;
      if (times.length === 0 || whole > Number(times[times.length - 1]))
        times.push(new Date(whole));
    }
    return times;
  };
  const scale = (time: number | Date) => place(time);
  return Object.assign(scale, {
    invert: (x: number) => new Date(clock.timeAt(width > 0 ? x / width : 0)),
    range: () => [0, width],
    ticks,
    tickFormat: (count?: number) => {
      const shown = ticks(count).map(Number);
      return (time: Date) => {
        const at = shown.indexOf(time.getTime());
        const text = iso(time.getTime());
        const near = [shown[at - 1], shown[at + 1]].some(
          (other) => other !== undefined && iso(other).slice(0, 16) === text.slice(0, 16),
        );
        const before = shown[at - 1];
        const day = before === undefined || iso(before).slice(0, 10) !== text.slice(0, 10);
        return `${day ? `${text.slice(5, 10)} ` : ""}${text.slice(11, near ? 19 : 16)}`;
      };
    },
  });
}
