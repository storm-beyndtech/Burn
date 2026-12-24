import type { GraphEdge } from "@burn/case-model";

export const DAY = 86_400_000;
/** How long a day with no time is read as (ADR-031): its own zone's, or from WAT's start to UTC's end. */
const DAYS_SEEN = [DAY - 1, DAY + 3_600_000 - 1];

/** When something was seen, for the views (ADR-031). */
export interface When {
  /** Where the views place it: its time, or the start of its day in UTC. */
  time: number;
  /** The first and last moment it can have been, when the case gives only the day. */
  day?: readonly [number, number];
}

const read = (seen: string | null) => {
  const time = seen === null ? Number.NaN : Date.parse(seen);
  return Number.isNaN(time) ? null : time;
};

/** When an edge was seen, or null when the case doesn't say. */
export function whenOf({
  firstSeen,
  lastSeen,
}: Pick<GraphEdge, "firstSeen" | "lastSeen">): When | null {
  const first = read(firstSeen);
  if (first === null) return null;
  const last = lastSeen === firstSeen ? first : read(lastSeen);
  if (last === null || !DAYS_SEEN.includes(last - first)) return { time: first };
  // The day ends in the UTC day of the same date, in WAT as in UTC.
  return { time: last - (last % DAY), day: [first, last] };
}

/** The same, remembering what it read: many legs of a case share a time. */
export function createWhen(): typeof whenOf {
  const known = new Map<string, When | null>();
  return (edge) => {
    // A day's first moment can also be written as a time, so only times are remembered.
    if (edge.firstSeen === null || edge.lastSeen !== edge.firstSeen) return whenOf(edge);
    let when = known.get(edge.firstSeen);
    if (when === undefined) {
      when = whenOf(edge);
      known.set(edge.firstSeen, when);
    }
    return when;
  };
}

/** A time to the second in UTC, or the day alone when that is all the case gives. */
export function whenText(time: number, dayOnly: boolean): string {
  const iso = new Date(time).toISOString();
  return dayOnly
    ? `${iso.slice(0, 10)}, no time given`
    : `${iso.slice(0, 19).replace("T", " ")} UTC`;
}
