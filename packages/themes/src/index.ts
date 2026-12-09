// The dockview theme the Workspace passes to dockview-react. Its class carries the skin in
// skins/dockview.css; no built-in dockview theme class is ever applied.
export const dockviewTheme = { name: "burn", className: "burn-dockview" } as const;

export { applyTheme, loadTheme, type ThemeTarget } from "./load";
export {
  colorTokens,
  type Polarity,
  parseTheme,
  type Theme,
  ThemeError,
  themeSchema,
  tokenName,
} from "./schema";
