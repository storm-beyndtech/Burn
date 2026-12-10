import type { Theme } from "@burn/themes";

/**
 * Each theme's colour variables under `[data-theme-scope=<id>]`, so a ThemeOption's swatch strip
 * shows that theme's colours whatever theme is on screen (ThemeOption README, "Theme scope").
 */
export function themeScopeCss(themes: readonly Theme[]): string {
  return themes
    .map((theme) => {
      const colors = Object.entries(theme.colors).map(([token, value]) => `--${token}: ${value};`);
      return `[data-theme-scope="${theme.id}"] { ${colors.join(" ")} }`;
    })
    .join("\n");
}
