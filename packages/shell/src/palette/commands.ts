import type { PaletteItem } from "@burn/ui";
import fuzzysort from "fuzzysort";
import { type ContextKeys, holds } from "../context-keys";
import type { Keybinding } from "../keybindings";
import type { Command } from "../registries/commands";

const LIKELY = 0.3;

/** The commands that apply now, as the palette lists them. */
export function listed(
  commands: readonly Command[],
  context: ContextKeys,
  bindings: readonly Keybinding[],
): PaletteItem[] {
  const keys = new Map(bindings.map(({ key, command }) => [command, key]));
  return commands
    .filter(
      ({ inPalette, when }) =>
        inPalette !== false && holds(inPalette, context) && holds(when, context),
    )
    .map(({ id, title, category, icon }) => {
      const key = keys.get(id);
      return {
        id,
        title,
        category,
        ...(icon && { icon }),
        ...(key !== undefined && { kbd: key.split("+") }),
      };
    });
}

/** The commands a few letters mean, the best match first. */
export const findCommands = (items: readonly PaletteItem[], query: string): PaletteItem[] =>
  fuzzysort
    .go(query, items, { key: "title", limit: 0, threshold: LIKELY })
    .map(({ obj, indexes }) => ({ ...obj, marks: [...indexes] }));
