// The dockview theme the Workspace passes to dockview-react. Its class carries the skin in
// skins/dockview.css; no built-in dockview theme class is ever applied.
export const dockviewTheme = { name: "burn", className: "burn-dockview" } as const;

export { builtinThemes, defaultThemes } from "./builtins";
export { applyTheme, loadTheme, type ThemeTarget } from "./load";
export {
  type ThemeContextValue,
  ThemeProvider,
  type ThemeProviderProps,
  themeStorageKey,
} from "./provider/ThemeProvider";
export { useTheme } from "./provider/useTheme";
export {
  colorTokens,
  type Polarity,
  parseTheme,
  type Theme,
  ThemeError,
  themeSchema,
  tokenName,
} from "./schema";
export { codeSkin, proseSkin } from "./skins/codemirror";
export { type SigmaSkin, type SkinNodeKind, sigmaSkin, skinNodeKinds } from "./skins/sigma";
