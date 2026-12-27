/**
 * BW-06-48: which names the graph writes, and how much of each. sigma picks names by a grid that
 * knows nothing of their length, so from afar whole titles lay on each other. Here each name is
 * tried in turn, the most important first: whole where there is room round it, brief where there is
 * less, and not at all where it would touch one already written or cover a dot about as large as
 * its own (BW-06-54).
 * The tooltip always has the whole.
 */
export interface Dot {
  id: string;
  /** Its middle and its radius, in pixels on screen. */
  x: number;
  y: number;
  r: number;
}
export interface NameCandidate extends Dot {
  /** The whole name and the brief one. */
  label: string;
  brief: string;
  /** Under the pointer or selected: always written, and whole. */
  must?: boolean;
}
export type NameLength = "whole" | "brief";

/** A brief name is this long at most; an address, `7xKX…3fQp`, already is. */
const BRIEF_CHARS = 10;
export const briefName = (label: string) =>
  label.length > BRIEF_CHARS ? `${label.slice(0, BRIEF_CHARS - 1).trimEnd()}…` : label;

/** A character's width in the label font, which is a mono, by its size. */
const ADVANCE = 0.6;
/** From a dot's edge to its name, in pixels, as sigma writes it. */
const GAP = 3;
/** Clear space round a name, across and down: a whole one asks for more, so it shows in the open. */
const CLEAR: Record<NameLength, readonly [number, number]> = { whole: [12, 5], brief: [4, 1] };

/** A dot of this radius on screen, in pixels, is one to see: a smaller node's name keeps off it. */
export const DOT = 4;
/** Dots within a quarter of each other's size count as equals. */
const NEARLY = 0.75;
/** How far a name's plate reaches past its letters, across and down, in pixels. */
const PLATE = [2, 4] as const;

/** Seen whole, a graph has this many names; close up, as many as there is room for up to the most. */
const NAMES_WHOLE = 14;
export const NAMES_CLOSE = 80;
/** Zoomed out past this camera ratio, names are brief: the shape is small, and they would cover it. */
const FAR = 1.4;

/** How many names to try at a camera ratio: 1 is the graph seen whole, less is closer. */
export const namesAt = (ratio: number) =>
  Math.min(NAMES_CLOSE, Math.max(3, Math.round(NAMES_WHOLE / ratio ** 1.6)));

type Box = readonly [x0: number, y0: number, x1: number, y1: number];
const touch = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** The names to write, from candidates in order of importance. */
export function fitNames(
  candidates: readonly NameCandidate[],
  { ratio, size, dots = [] }: { ratio: number; size: number; dots?: readonly Dot[] },
): Map<string, NameLength> {
  const written: Box[] = [];
  const names = new Map<string, NameLength>();
  const box = (
    { x, y, r }: NameCandidate,
    text: string,
    [across, down]: readonly number[],
  ): Box => [
    x + r + GAP - (across as number),
    y - size * 0.6 - (down as number),
    x + r + GAP + text.length * size * ADVANCE + (across as number),
    y + size * 0.6 + (down as number),
  ];
  for (const each of [...candidates].sort((a, b) => Number(b.must ?? 0) - Number(a.must ?? 0))) {
    const tries: readonly NameLength[] = each.must
      ? ["whole"]
      : ratio > FAR || each.brief === each.label
        ? ["brief"]
        : ["whole", "brief"];
    for (const length of tries) {
      const text = length === "whole" ? each.label : each.brief;
      if (!each.must) {
        const room = box(each, text, CLEAR[length]);
        if (written.some((other) => touch(room, other))) continue;
        const plate = box(each, text, PLATE);
        const covers = ({ id, x, y, r }: Dot) =>
          id !== each.id && r >= each.r * NEARLY && touch(plate, [x - r, y - r, x + r, y + r]);
        if (dots.some(covers)) continue;
      }
      written.push(box(each, text, [0, 0]));
      names.set(each.id, length);
      break;
    }
  }
  return names;
}

export const sameNames = (a: ReadonlyMap<string, NameLength>, b: ReadonlyMap<string, NameLength>) =>
  a.size === b.size && [...a].every(([id, length]) => b.get(id) === length);
