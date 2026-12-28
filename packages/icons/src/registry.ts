// BW-03-08: IconName → glyph, per set. `<Icon>` resolves every UI icon through `glyphFor`, so a
// set swaps in here without touching a call site.
import type { IconGlyph, IconSet } from "./glyph";
import type { IconName } from "./names";
import { burn } from "./sets/burn";
import { lucide } from "./sets/lucide";

export const iconSets = { burn, lucide } as const satisfies Record<string, IconSet>;

export type IconSetName = keyof typeof iconSets;

/** The glyph for a role in a set (Burn's, which is Lucide but for the views). */
export function glyphFor(name: IconName, set: IconSetName = "burn"): IconGlyph {
  const glyph = iconSets[set][name] as IconGlyph | undefined;
  // Names that reach here from data, not code, are checked too.
  if (!glyph) throw new Error(`Unknown icon: ${name}`);
  return glyph;
}
