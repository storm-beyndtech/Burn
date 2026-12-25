# 06 · Icons

## The rule

| Area | Source | Size | Style |
|---|---|---|---|
| All UI icons (activity bar, toolbars, tabs, menus, palette, status bar, inspector, map controls) | Lucide, through `<Icon name>` | 16px (`md`), 14px (`sm`) in dense rows, 24px in the activity bar | `strokeWidth 1.5`, `absoluteStrokeWidth`, colour `currentColor` from `--icon-fg` |
| Files and folders (tree, tabs, palette results, breadcrumbs) | Material Icon Theme SVG subset, through `<FileIcon path>` | 16px | As shipped, multi-colour |

That's two sources, each with one job, so no area ever mixes them. Lucide is our only UI set, and the "minimal" file-icon theme reuses Lucide's `file` and `folder` glyphs.

We dropped Codicons. Their CC-BY-4.0 licence would be fine with a credit line, but a single UI set is simpler and looks more consistent.

## How it's wired

```
packages/icons/src/
  names.ts        export type IconName = 'explorer' | 'search' | … (the one list)
  registry.ts     sets: { lucide: Record<IconName, Component>, burn?: … }
  sets/lucide.ts  explorer: FolderTree, search: Search, … (the only lucide-react import)
  file-icons/     resolve(path) → svg id, theme.ts ('material' | 'minimal')
```

- **Icons are named by role, not glyph.** `<Icon name="explorer"/>`, never `<FolderTree/>`. Changing the glyph behind a role is one line in `sets/lucide.ts`.
- **Lint fences the libraries.** Biome bans `lucide-react` outside `sets/lucide.ts`, `material-icon-theme` outside `packages/icons/scripts`, and `@vscode/codicons` everywhere.
- **The Material subset is copied at build time.** `scripts/build-material-subset.ts` reads `generateManifest()` from `material-icon-theme` (MIT, v5.x) and copies the SVGs for about 150 extensions and filenames we support, plus folder icons and fallbacks. That keeps the subset under 300KB, and unknown types get the generic file icon.
- **Accessibility:** decorative icons get `aria-hidden`. An icon with meaning gets a `label`, and every `IconButton` needs a `label` (that's a type error otherwise).

## Credits (NOTICE.md)

- **Lucide** is ISC. Credit Lucide Contributors, and the Feather icons (MIT, Cole Bemis) that Lucide started from.
- **Material Icon Theme** is MIT (Material Extensions / Philipp Kief). Its icons partly come from Material Design Icons (Apache-2.0, Google, and Pictogrammers), so keep the Apache-2.0 notice.
- **Not used:** vscode-icons (its artwork is CC BY-SA), Codicons and Seti. None of them get bundled.

## Burn Icons (optional, M20)

This is our own set for the 42 icons people see most. It swaps in through the registry, so no call site changes. We only do this once the app is stable and the icons are the weak spot.

### Grid spec

| Rule | Value |
|---|---|
| Canvas | 24 × 24, `viewBox="0 0 24 24"` |
| Live area | 20 × 20 (2px padding on every side). Nothing crosses it except optical overshoot of round shapes, max 0.5px |
| Keylines | Circle Ø20, square 18 × 18, portrait 16 × 20, landscape 20 × 16 |
| Stroke | 1.5px, `stroke-linecap="round"`, `stroke-linejoin="round"`, no fills (except dots of Ø3 or less, filled) |
| Corner radius | 2px on rectangles 8px and bigger, 1px on smaller ones, 0 only where a corner meets another stroke |
| Geometry snapping | Points on the 0.25px grid. Horizontal and vertical strokes centred on .75 or .25 so they land on whole pixels at 16px (1.5 × 16/24 = 1px) |
| Optical size | Draw at 24, then review at 16 and 14. Any gap or detail smaller than 3px at 24 (2px at 16) gets merged or dropped. If an icon can't survive that, it gets a `-16` variant drawn on a 16 grid with a 1px stroke |
| Visual weight | Compare against a reference square at 18 × 18. Circles and diagonal-heavy shapes get scaled to match its weight |
| Metaphor | One idea per icon, no text, no perspective. Domain icons (wallet, receipt, trace) share one visual language: rounded rect plus one distinguishing mark |

### Pipeline

1. Draw in Figma on the grid template (`spec/grid.svg`), then export SVG to `packages/burn-icons/svg/<name>.svg`.
2. `scripts/lint-svg.ts` checks the viewBox, stroke width, caps and joins, no fills, no transforms and no ids. It fails with the rule named.
3. SVGO (`svgo.config.mjs`):
   - removes dimensions, ids and metadata;
   - converts colours to `currentColor`;
   - rounds to 2 decimals;
   - keeps the viewBox;
   - sorts attributes.
4. `scripts/generate.ts` turns each SVG into a typed React component (one per icon, tree-shakeable) plus `src/generated/index.ts` and the `burn` registry set. The output is deterministic, and generated files are never edited by hand.
5. The workshop shows a side-by-side sheet (Lucide vs Burn at 14, 16 and 20, light and dark) and snapshots it.

### The 42 icons

| Group | Icons |
|---|---|
| Chrome | explorer, search, entities, timeline, graph, settings, close, chevron-right, chevron-down, more, plus |
| Layout | split-right, split-down, maximise, restore, float, popout, hide (Lucide glyphs from M7; if M20 goes ahead, add them as one more drawing batch) |
| Ordering | move-up, move-down (Lucide glyphs from M6, for reordering colour groups; if M20 goes ahead, add them to the layout batch) |
| Camera | zoom-in, zoom-out, fit, focus (Lucide glyphs from M6, for the graph and map camera controls; if M20 goes ahead, add them to the layout batch) |
| Files | folder, folder-open, file, note, table, data, script, picture (Lucide glyphs from M7, for the Explorer; a receipt file takes `receipt`), sidebar (the button that hides the left side) |
| Actions | filter, sort, copy, check, external-link, split, maximize, pin, refresh, play, pause |
| Status | warning, error, info, step, seal, publish, agent, cost, flow, heatmap |
| Domain | wallet, token, transaction, program, receipt, observation, hypothesis, derived, trace, replay |

**Files today.** The Material subset waits for [ADR-046](adr/ADR-046-our-own-file-tree-and-glyphs.md). Until it is decided, `<FileIcon path>` draws a file by its kind from the UI set: `file-icons/resolve.ts` says which glyph a path gets.

Later we could draw a Burn file-icon theme too, the way Cursor's Agents window moved from Seti to its own file icons in release 3.31. That would be a third option in `file-icons/theme.ts`.
