import type { Theme } from "@burn/themes";
import type { Command } from "../registries/commands";

/** BW-07-08: the theme picker's choices, each a command, so the palette has them too. */
export const themeCommands = (
  themes: readonly Theme[],
  setTheme: (id: string) => void,
): readonly Command[] =>
  themes.map(({ id, name }) => ({
    id: `theme.${id}`,
    title: `Use ${name}`,
    category: "Theme",
    icon: "theme",
    when: `theme != ${id}`,
    run: () => setTheme(id),
  }));
