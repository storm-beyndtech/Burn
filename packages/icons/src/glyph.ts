// What every set draws: one glyph per IconName. Sets import these types; the registry imports
// the sets, so the imports only point one way.
import type { ComponentType } from "react";
import type { IconName } from "./names";

/** What a set's glyph accepts. Stroke and colour are fixed by the set. */
export interface GlyphProps {
  /** Edge length in pixels. */
  size: number;
  className?: string;
}

export type IconGlyph = ComponentType<GlyphProps>;

/** A set must draw every role: a missing name is a type error. */
export type IconSet = Readonly<Record<IconName, IconGlyph>>;
