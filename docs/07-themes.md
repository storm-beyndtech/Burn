# 07 · Themes

## Format

A theme is one JSON file validated by `packages/themes/src/schema.ts` (zod). It sets every colour token in [04-design-tokens](04-design-tokens.md#colour-set-per-theme-see-07-themes) and nothing else.

```json
{
  "id": "burn-graphite",
  "name": "Burn Graphite",
  "polarity": "dark",
  "colors": { "surface-0": "#0f0f0f", "surface-1": "#141414", "…": "…" },
  "credits": null
}
```

If a token is missing, loading fails and the error names the missing token.

## How switching works

1. `ThemeProvider` writes the colour tokens as CSS variables on `:root`. Nothing remounts.
2. It fires a `themechange` event. The CodeMirror, sigma and visx skins listen and update their colours in place. The CodeMirror skin uses a compartment reconfigure, and sigma refreshes its settings.
3. The Shiki theme is regenerated from the syntax tokens, so code blocks get re-highlighted lazily, only where they're visible.
4. The choice is saved to localStorage. The first run follows `prefers-color-scheme`.

The budget is under 100ms to visible switch, with open tabs and scroll positions kept.

## Built-in themes (M3)

**Rugburn Dark (default dark)** and **Rugburn Light (default light)**
- Every value is fixed in the colour tables in [04-design-tokens](04-design-tokens.md#colour-set-per-theme-see-07-themes). The theme files copy them exactly.
- Warm-neutral surfaces with ember orange (`--ember`) for active traces and navigation marks only.
- The accent (links, focus, primary button) is a calmer amber in dark and a deep orange in light, separate from ember.

**Burn Graphite (dark)**
- Our own Cursor-style neutral dark.
- Neutral greys: roughly `#0f0f0f` surface-0, `#141414` surface-1, `#181818` surface-2, `#222222` surface-3, `#2b2b2b` border, `#e6e6e6` text, `#9b9b9b` muted.
- One blue accent, about `#3b82f6`, with hover a step lighter. It covers focus, selection, links and the primary button.
- Muted syntax colours.
- We pick and tune every value ourselves. We don't open, copy or import Cursor's theme file, and we never use Cursor's name for it.

**Catppuccin Mocha (dark)** and **Catppuccin Latte (light)**
- These map the official Catppuccin palette (MIT) onto our roles.
- The credit goes in NOTICE.md.

## Rules every theme must pass

Tests run in CI for every theme.

- **Contrast:** text on every surface is at least 4.5:1, large text and icons at least 3:1, the focus ring against neighbouring surfaces at least 3:1, and selection against its surface at least 1.3:1 (so it's visible but quiet).
- **Accent discipline:** only `--accent`, `--ember`, the status colours and the viz palettes may have chroma above 20 (in OKLCH). Surfaces and text stay neutral or tinted.
- **Coverage:** the workshop's AllStates stories, rendered in the theme, contain no computed colour outside the theme's token values (BW-03-07).
- **Colour-blind safety:** the `viz-cat` order stays distinguishable under deuteranopia and protanopia simulation (Storybook's a11y vision simulator plus a ΔE check).

## Importer (M21)

`importer/vscode.ts` maps a VS Code colour theme onto our tokens.

| VS Code key | Our token |
|---|---|
| `editor.background` | `surface-2` |
| `sideBar.background` | `surface-1` |
| `activityBar.background` / `titleBar.activeBackground` | `surface-0` |
| `editorWidget.background` / `quickInput.background` | `surface-3` |
| `focusBorder` | `focus-ring` |
| `list.activeSelectionBackground` | `selection-bg` |
| `list.hoverBackground` | `hover-bg` |
| `textLink.foreground` / `button.background` | `accent` |
| `foreground` / `descriptionForeground` / `disabledForeground` | `text` / `text-muted` / `text-faint` |
| `tokenColors` scopes | `syntax-*` |

Anything missing gets derived from the nearest surface, and the result has to pass the contrast rules or the importer reports which pairs fail.

Bundled imports, all MIT:
- Tokyo Night;
- GitHub Dark and Light;
- Dracula;
- Nord.

Each one is credited in NOTICE.md.
