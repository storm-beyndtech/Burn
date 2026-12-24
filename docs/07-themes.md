# 07 · Themes

## Format

A theme is one JSON file validated by `packages/themes/src/schema.ts` (zod). It sets every colour token in [04-design-tokens](04-design-tokens.md#colour-set-per-theme-see-07-themes) and nothing else.

```json
{
  "id": "burn-dark",
  "name": "Burn Dark",
  "polarity": "dark",
  "colors": { "surface-0": "#0f0f0f", "surface-1": "#141414", "…": "…" },
  "credits": null
}
```

If a token is missing, loading fails and the error names the missing token.

## How switching works

1. `ThemeProvider` writes the colour tokens as CSS variables on `:root`. Nothing remounts.
2. It fires a `themechange` event. The sigma and visx skins listen and update their colours in place: sigma refreshes its settings. The CodeMirror skin is written in our CSS variables, so step 1 already recoloured it.
3. The Shiki theme is regenerated from the syntax tokens, so code blocks get re-highlighted lazily, only where they're visible.
4. The choice is saved to localStorage. The first run follows `prefers-color-scheme`.

The budget is under 100ms to visible switch, with open tabs and scroll positions kept.

## Built-in themes (M3)

The built-in set is the three themes from the KYLIE replay (ADR-027). Their look is fixed by the replay's reference captures, and the token reconciliation ticket (BW-02-13, in M2) settles any value that differs.

**Burn Dark (default)**
- The replay's local default: the Burn appearance layer (`burn-replay-study/candidate.css`) over the KYLIE workstation. Neutral near-black surfaces with the map recessed below the working panes, chrome quieter still, a sunken fill for pressed controls, and a lighter fill for the current row.
- Every value is in the Burn Dark column of [04-design-tokens](04-design-tokens.md#colour-set-per-theme-see-07-themes), settled by BW-02-13. The theme file copies it exactly.
- Ember (`#ff751a`) for active traces and navigation marks only, as in every theme. The accent (links, focus, primary button) is the layer's soft amber, separate from ember.

**Rugburn Dark** and **Rugburn Light (default light)**
- Rugburn Dark is the replay's cool blue-grey dark; Rugburn Light is its neutral paper light. Like Burn Dark, both recess the map below the working panes. BW-03-02 reconciled their 04 columns with the replay, and the theme files copy them exactly.
- As in Burn Dark, the current row gets a fill that meets the 1.3:1 selection rule instead of the replay's sunken fill, which stays for pressed controls.
- Ember orange (`--ember`) for active traces and navigation marks only.
- The accent (links, focus, primary button) is separate from ember.

Catppuccin Mocha and Latte, and the imported themes, ship with the importer in M18.

## Rules every theme must pass

Tests run in CI for every theme.

- **Contrast:** text on every surface is at least 4.5:1, large text and icons at least 3:1, the focus ring against neighbouring surfaces at least 3:1, and selection against its surface at least 1.3:1 (so it's visible but quiet). A theme may skip a pair only through a waiver named in 04 with its reason; the generator prints it and fails once the pair passes again. None is open today.
- **Accent discipline:** only `--accent`, `--ember`, the status colours and the viz palettes may have chroma above 20 (in OKLCH). Surfaces and text stay neutral or tinted.
- **Coverage:** the workshop's AllStates stories, rendered in the theme, contain no computed colour outside the theme's token values (BW-03-06).
- **Colour-blind safety:** the `viz-cat` order stays distinguishable under deuteranopia and protanopia simulation (Storybook's a11y vision simulator plus a ΔE check).

## Importer (M18)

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
