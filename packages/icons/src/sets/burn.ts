// BW-07-28: the glyphs Burn draws itself, on the grid of 06-icons: one per view, for the bar. Each
// is strokes and one solid part, which takes `--icon-mark` where a parent sets it. What moves has a
// name in `data-part` and the point it turns or grows from (BW-07-29); a parent's CSS moves it.
// Every role not drawn here is Lucide's.
import { createElement, type ReactElement } from "react";
import type { IconGlyph, IconSet } from "../glyph";
import { lucide } from "./lucide";

type Part = { part?: string; origin?: string };
const named = ({ part, origin }: Part) => ({
  ...(part && { "data-part": part }),
  ...(origin && { style: { transformOrigin: origin } }),
});
/** Strokes, in the glyph's own colour and width. */
const lines = (d: string, at: Part = {}) => createElement("path", { d, ...named(at) });
/** A way across, in the mark's colour. Its length is 1, so it can be drawn from its start. */
const route = (d: string) =>
  createElement("path", {
    d,
    pathLength: 1,
    "data-part": "route",
    strokeWidth: 2,
    style: { stroke: "var(--icon-mark, currentColor)" },
  });
const solid = (d: string, { part, origin }: Part = {}) =>
  createElement("path", {
    d,
    ...(part && { "data-part": part }),
    stroke: "none",
    style: { fill: "var(--icon-mark, currentColor)", ...(origin && { transformOrigin: origin }) },
  });
const group = (at: Part, ...inside: ReactElement[]) => createElement("g", named(at), ...inside);

function drawn(name: string, ...parts: ReactElement[]): IconGlyph {
  const glyph: IconGlyph = ({ size, className }) =>
    createElement(
      "svg",
      {
        xmlns: "http://www.w3.org/2000/svg",
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        // 1.5px at any size, as Lucide's `absoluteStrokeWidth`.
        strokeWidth: (1.5 * 24) / size,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        className,
        "aria-hidden": true,
        focusable: false,
      },
      ...parts,
    );
  glyph.displayName = `Burn(${name})`;
  return glyph;
}

export const burn: IconSet = {
  ...lucide,
  // A folder with a page standing in it, and its label.
  explorer: drawn(
    "explorer",
    lines("M7 8.75v-3.5a1.5 1.5 0 0 1 1.5-1.5h5.25L17 7v3.75", { part: "page" }),
    lines(
      "M3.75 10.5A1.75 1.75 0 0 1 5.5 8.75h3.6a1.75 1.75 0 0 1 1.3.58l.75.84a1.75 1.75 0 0 0 1.3.58h6.05a1.75 1.75 0 0 1 1.75 1.75v5.75a2 2 0 0 1-2 2H5.75a2 2 0 0 1-2-2z",
    ),
    solid("M7.75 15h4a1 1 0 0 1 0 2h-4a1 1 0 0 1 0-2z"),
  ),
  // A wallet, shut by its clasp.
  entities: drawn(
    "entities",
    lines(
      "M17.25 8.25v-2a1.5 1.5 0 0 0-1.5-1.5H6a2.25 2.25 0 0 0-2.25 2.25v10A2.75 2.75 0 0 0 6.5 19.75h11A2.75 2.75 0 0 0 20.25 17M20.25 11A2.75 2.75 0 0 0 17.5 8.25H6A2.25 2.25 0 0 1 3.75 6",
    ),
    solid("M16 11.25h5.25a.75.75 0 0 1 .75.75v4a.75.75 0 0 1-.75.75H16a2.75 2.75 0 0 1 0-5.5z", {
      part: "clasp",
      origin: "22px 14px",
    }),
  ),
  // One source going out to several wallets, with the way to one of them picked.
  map: drawn(
    "map",
    lines(
      "M5 7.25a1.5 1.5 0 0 1 1.5 1.5v6.5a1.5 1.5 0 0 1-3 0v-6.5A1.5 1.5 0 0 1 5 7.25zM6.75 10C12 10 11.5 5.5 16.75 5.5M6.75 14c5.25 0 4.75 4.5 10 4.5M18.5 3.75h.5a1.5 1.5 0 0 1 1.5 1.5v.5a1.5 1.5 0 0 1-1.5 1.5h-.5a1.75 1.75 0 0 1 0-3.5zM18.5 16.75h.5a1.5 1.5 0 0 1 1.5 1.5v.5a1.5 1.5 0 0 1-1.5 1.5h-.5a1.75 1.75 0 0 1 0-3.5z",
    ),
    route("M9.5 12h7"),
    solid("M21.1 12a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0z", {
      part: "end",
      origin: "18.5px 12px",
    }),
  ),
  // A hub and what hangs off it, at uneven reach.
  graph: drawn(
    "graph",
    lines(
      "M8.5 9.9 6.4 7M13.6 10.6l3-2.9M9 15.6l-2.4 2.2M14 14.6l3.2 1.9M7.25 5.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM20.75 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM6.75 19a1.75 1.75 0 1 1-3.5 0 1.75 1.75 0 0 1 3.5 0zM20.75 17.5a1.75 1.75 0 1 1-3.5 0 1.75 1.75 0 0 1 3.5 0z",
      { part: "web", origin: "11px 12.75px" },
    ),
    solid("M14.25 12.75a3.25 3.25 0 1 1-6.5 0 3.25 3.25 0 0 1 6.5 0z", {
      part: "hub",
      origin: "11px 12.75px",
    }),
  ),
  // What speaks for a claim, weighed against what speaks against it.
  proof: drawn(
    "proof",
    lines("M12 3.75v16.5M8 20.25h8"),
    group(
      { part: "beam", origin: "12px 6.5px" },
      lines(
        "M4.75 6.5h14.5M5.25 6.5 2.75 13M5.25 6.5 7.75 13M18.75 6.5 16.25 13M18.75 6.5l2.5 6.5",
      ),
      solid(
        "M2.4 12.75h5.7a.6.6 0 0 1 .6.7 3.45 3.45 0 0 1-6.9 0 .6.6 0 0 1 .6-.7zM15.9 12.75h5.7a.6.6 0 0 1 .6.7 3.45 3.45 0 0 1-6.9 0 .6.6 0 0 1 .6-.7z",
      ),
    ),
  ),
  // A launch: each row of that view is one.
  campaign: drawn(
    "campaign",
    group(
      { part: "ship" },
      lines(
        "M9 15.25c-.9-.9-1.6-1.9-1.6-1.9.5-4.9 3.7-8.7 12.85-9.6-.9 9.15-4.7 12.35-9.6 12.85 0 0-.75-.45-1.65-1.35zM7.9 10.5H5.6a1.75 1.75 0 0 0-1.5.85L3.25 12.8l3.9.75M13.5 16.1v2.3a1.75 1.75 0 0 1-.85 1.5l-1.45.85-.75-3.9M16.35 9.25a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0z",
      ),
      solid(
        "M6.6 15.2c1.1 0 2.2 1.1 2.2 2.2 0 1.9-2.4 3-5 3.3a.45.45 0 0 1-.5-.5c.3-2.6 1.4-5 3.3-5z",
        { part: "flame", origin: "8.5px 15.5px" },
      ),
    ),
  ),
  agent: drawn(
    "agent",
    lines(
      "M7.25 8.25h9.5a3 3 0 0 1 3 3v5.5a3 3 0 0 1-3 3h-9.5a3 3 0 0 1-3-3v-5.5a3 3 0 0 1 3-3zM12 8.25V5.5M1.75 12.75v2.5M22.25 12.75v2.5",
    ),
    solid("M13.5 4a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z"),
    solid(
      "M9 12a1.25 1.25 0 0 1 1.25 1.25v1.5a1.25 1.25 0 0 1-2.5 0v-1.5A1.25 1.25 0 0 1 9 12zM15 12a1.25 1.25 0 0 1 1.25 1.25v1.5a1.25 1.25 0 0 1-2.5 0v-1.5A1.25 1.25 0 0 1 15 12z",
      { part: "eyes", origin: "12px 14px" },
    ),
  ),
  // A clock whose round has gaps in it, as the days of a case do.
  timeline: drawn(
    "timeline",
    lines("M12 3.5A8.5 8.5 0 1 1 3.5 12M4.64 7.75h.01M7.75 4.64h.01"),
    solid(
      "M12 6.5a1 1 0 0 1 1 1v3.95l2.85 1.9a1 1 0 0 1-1.1 1.67l-3.3-2.2A1 1 0 0 1 11 12V7.5a1 1 0 0 1 1-1z",
      { part: "hands", origin: "12px 12px" },
    ),
  ),
};
