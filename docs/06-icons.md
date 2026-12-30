# 06 · Icons

## The rule

| Area | Source | Size | Style |
|---|---|---|---|
| All UI icons (toolbars, tabs, menus, palette, status bar, inspector, map controls) | Lucide, through `<Icon name>` | 16px (`md`), 14px (`sm`) in dense rows | `strokeWidth 1.5`, `absoluteStrokeWidth`, colour `currentColor` from `--icon-fg` |
| The views, in the ActivityBar and wherever a view is named by its icon | Our own eight, and Lucide's glass for the search, through `<Icon name>` | 24px (`activity`) in the bar | The grid of Burn Icons below: 1.5px strokes and one part that carries the mark, which is the ember while the view is in use |
| Files (tree, tabs, palette and search results) | 25 glyphs of Seti, the icons VS Code and Cursor start with, through `<FileIcon path>` | 16px | One flat shape in the colour of its kind, a `--file-*` token |

That's three sources, each with one job. Lucide is our only library of UI icons; the seven views have their own, because Lucide has nothing that says what they do (BW-07-28). In the tree a folder has only its chevron, as in both editors; elsewhere it has Lucide's `folder`. A receipt is Burn's own kind of file, so it has Lucide's `receipt`, as in the rest of the app.

**The colours of files mean kinds of file, and nothing else.** On the map, in the graph and in a pane, hue is money and light is proof, so the `--file-*` colours stay on file icons. They are tokens: each theme sets its own.

We dropped Codicons. Their CC-BY-4.0 licence would be fine with a credit line, but a single UI set is simpler and looks more consistent.

## How it's wired

```
packages/icons/src/
  names.ts        export type IconName = 'explorer' | 'search' | … (the one list)
  registry.ts     sets: { burn, lucide }, each a Record<IconName, Component>; burn is the one in use
  sets/burn.ts    the seven views, drawn here; every other role is Lucide's
  sets/lucide.ts  explorer: FolderTree, search: Search, … (the only lucide-react import)
  file-icons/     fileLook(path) → glyph and colour, seti.ts (the glyphs)
```

- **Icons are named by role, not glyph.** `<Icon name="explorer"/>`, never `<FolderTree/>`. Changing the glyph behind a role is one line in `sets/lucide.ts`.
- **A view's icon can move.** What moves in it has a name (`data-part`) and the point it turns or grows from; the ActivityBarItem's CSS moves it, once, when the view comes into use (BW-07-29). No icon loops; only the Burn mark at the foot of the bar does, as in the replay (BW-07-33).
- **Lint fences the libraries.** Biome bans `lucide-react` outside `sets/lucide.ts`, `material-icon-theme` and `@vscode/codicons` everywhere.
- **Only the glyphs we use come in.** `seti.ts` holds one path for each of the 25, about 20KB in all. An ending we don't know gets the plain file, in no colour.
- **Accessibility:** decorative icons get `aria-hidden`. An icon with meaning gets a `label`, and every `IconButton` needs a `label` (that's a type error otherwise).

## Credits (NOTICE.md)

- **Lucide** is ISC. Credit Lucide Contributors, and the Feather icons (MIT, Cole Bemis) that Lucide started from.
- **Seti UI** is MIT (Jesse Weed). Its notice is in `NOTICE.md`, and [the intake note](intake/seti-icons.md) says where the shapes come from.
- **Not used:** vscode-icons (its artwork is CC BY-SA), Codicons and Material Icon Theme. None of them get bundled.

## Burn Icons (optional, M20)

The seven views are drawn (BW-07-28): explorer, map, graph, proof, campaign, agent and timeline. The rest of this is our own set for the 42 icons people see most. It swaps in through the registry, so no call site changes. We only do this once the app is stable and the icons are the weak spot.

### Grid spec

| Rule | Value |
|---|---|
| Canvas | 24 × 24, `viewBox="0 0 24 24"` |
| Live area | 20 × 20 (2px padding on every side). Nothing crosses it except optical overshoot of round shapes, max 0.5px |
| Keylines | Circle Ø20, square 18 × 18, portrait 16 × 20, landscape 20 × 16 |
| Stroke | 1.5px, `stroke-linecap="round"`, `stroke-linejoin="round"`, no fills (except dots of Ø3 or less, filled, and the part of a view's icon that carries the mark) |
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
| Layout | split-right, split-down, maximise, restore, float, popout, hide, window-minimise, window-maximise, window-restore (Lucide glyphs from M7; if M20 goes ahead, add them as one more drawing batch) |
| Ordering | move-up, move-down (Lucide glyphs from M6, for reordering colour groups; if M20 goes ahead, add them to the layout batch) |
| Camera | zoom-in, zoom-out, fit, focus (Lucide glyphs from M6, for the graph and map camera controls; if M20 goes ahead, add them to the layout batch) |
| Files | folder, folder-open, open-file (the button that opens the file a record is written in) |
| Actions | filter, sort, copy, check, external-link, split, maximize, pin, refresh, play, pause |
| Status | warning, error, info, step, seal, publish, agent, cost, flow, heatmap |
| Domain | wallet, token, transaction, program, receipt, observation, hypothesis, derived, trace, replay |

**Where this stands.** Seti took the place of Material with [ADR-047](adr/ADR-047-our-own-file-tree-and-glyphs.md), accepted 2026-12-27. `file-icons/resolve.ts` says which glyph and colour a path gets.

Later we could draw a Burn file-icon theme too, the way Cursor's Agents window moved from Seti to its own file icons in release 3.31. It would swap in behind `fileLook`.
