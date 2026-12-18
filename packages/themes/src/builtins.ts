// The built-in themes (07-themes): the three themes the KYLIE replay draws (ADR-027).
import { type Polarity, parseTheme, type Theme } from "./schema";
import burnDark from "./themes/burn-dark.json";
import rugburnDark from "./themes/rugburn-dark.json";
import rugburnLight from "./themes/rugburn-light.json";

export const builtinThemes: readonly Theme[] = [burnDark, rugburnDark, rugburnLight].map((file) =>
  parseTheme(file),
);

/** What the first run picks for each OS preference: Burn Dark, or Rugburn Light (default light). */
export const defaultThemes: Readonly<Record<Polarity, string>> = {
  dark: "burn-dark",
  light: "rugburn-light",
};
