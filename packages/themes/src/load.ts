// BW-03-01: writes a theme's colour tokens as CSS variables. The element keeps its children, so
// nothing remounts; the provider (BW-03-04) decides when to call it.
import { parseTheme, type Theme } from "./schema";

/** The part of an element the loader writes to. `document.documentElement` in the app. */
export interface ThemeTarget {
  style: { setProperty(name: string, value: string): void };
  dataset: Record<string, string | undefined>;
}

/** Sets every colour variable, then `data-theme` and `data-polarity` (the light shadows key off it). */
export function applyTheme(theme: Theme, target: ThemeTarget) {
  for (const [token, value] of Object.entries(theme.colors)) {
    target.style.setProperty(`--${token}`, value);
  }
  target.dataset.theme = theme.id;
  target.dataset.polarity = theme.polarity;
}

/** Validates a theme file's JSON and applies it. Throws `ThemeError` without touching the target. */
export function loadTheme(input: unknown, target: ThemeTarget): Theme {
  const theme = parseTheme(input);
  applyTheme(theme, target);
  return theme;
}
