import { useContext } from "react";
import { ThemeContext, type ThemeContextValue } from "./ThemeProvider";

/** The theme on screen, the themes to choose from, and the switch. Needs a ThemeProvider above. */
export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme needs a ThemeProvider above it.");
  return value;
}
