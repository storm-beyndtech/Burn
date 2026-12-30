# 08 · Guardrails

These rules keep the app feeling premium. Each one is backed by a token, a lint rule or a test.

## Where it tends to go wrong, and what catches it

| Risk | What catches it |
|---|---|
| A new pane or toolbar appears that doesn't fit the frame | The fence (below), plus review against 05-components |
| Someone builds a drawer or slide-over and calls it a panel | The overlay allowlist check (BW-07-19) and the fluid acceptance suite |
| A view only works in one spot | The fluid suite moves every view through every group type |
| A third-party widget shows its default skin | Skins in `themes/skins`, plus the theme coverage test |
| Two icon styles end up side by side | One UI set (Lucide via `<Icon>`), plus lint on direct imports |
| Padding and font sizes creep up one PR at a time | Tokens only (stylelint `declaration-strict-value`), plus visual snapshots |
| Animations bounce or lag | Motion tokens capped at 140ms, but for the 240ms of a view's icon (BW-07-29) and the slow loop of the Burn mark (BW-07-33), plus reduced-motion tests |
| Tidy demo data hides layout bugs | Real-shape and worst-case fixtures in every screenshot test |
| The map stutters on a real case | The perf harness in CI, which fails on a 10% regression |
| An agent "improves" things outside its ticket | Files-touched lists, plus a CI check that diffs every commit against its own ticket's list (`tools/ticket-scope`) |

## The frame: fixed chrome, fluid workspace

There are three fixed bars, and the Workspace between them is **one dockview layout tree** (see [02-architecture](02-architecture.md#fluid-layout)). The earlier draft talked about "six regions". The sidebar, dock and inspector were never fixed slots. They're just where the **default arrangement** puts views.

The TitleBar holds two things: what the case calls itself, and one button for the palette, which goes to any file or command (BW-07-10, BW-07-34). In the desktop app it also has the window's own buttons and a button that opens a case folder, and there is no other bar over it (BW-08-03). It has no breadcrumbs, since a tab already names its file. The ActivityBar is back with its items (BW-07-13): every view but the Inspector, which comes with a selection. Only the view in use is marked there: raised to the surface of the panes and joined to them, with ember stripes on the outer edge (BW-07-28, BW-07-31). A view alone at the left has no tab strip: its item in the bar names it, opens it and closes it (BW-07-30).

### Default arrangement (the first layout a case gets)

The timeline opens as a strip to move the clock by, so the main views keep the room. Expand gives it space for its lanes and the busiest wallets, and Shrink goes back. Its edge drags like any other. Every group in the grid also has Full screen, which hides the other groups and the side groups until it is pressed again (BW-06-39).

```
┌──────────────────────────────────────────────────────────────────────────┐
│ TitleBar: case · find a file or a command · mode switch (M13)      44px  │
├────┬──────────────┬──────────────────────────────────────┬───────────────┤
│ A  │ left edge    │ centre group(s)                      │ right edge    │
│ c  │ group        │ ┌ map ─┬ WAL-001.md ─┬ graph ┐        │ group         │
│ t  │ [Explorer]   │ │                             │      │ [Inspector]   │
│ i  │ [Search]     │ │  active view                │      │               │
│ v  │ [Entities]   │ │                             │      │               │
│ i  │              │ ├─────────────────────────────┤      │               │
│ t  │  (stacked    │ │ timeline (split below)      │      │               │
│ y  │   as tabs)   │ └─────────────────────────────┘      │               │
├────┴──────────────┴──────────────────────────────────────┴───────────────┤
│ StatusBar: source · case clock · selection · credits · theme · sync 24px │
└──────────────────────────────────────────────────────────────────────────┘
```

The right side is there only while something is selected, and closing it, or Escape, gives its room back. It is one pane without a tab strip. Ctrl+Alt+B puts it away while something stays selected. The left side holds the files, the search or the entities, one at a time, and the bar goes between them. The last two wait in the bar until they are asked for (BW-07-34, BW-09-12). Runs is in the agents tab. Nothing unbuilt or empty has a place on screen (BW-09-09).

### The same Workspace after the user rearranged it

```
┌──────────────────────────────────────────────────────────────────────────┐
│ TitleBar                                                                 │
├────┬───────────────────────────────┬─────────────────────────────────────┤
│ A  │ graph ┬ map                   │ Inspector ┬ Explorer                │
│ c  │ (Graph and Map stacked)       │ (Explorer dragged in and stacked    │
│ t  │                               │  as a tab beside the Inspector)     │
│ i  ├───────────────────────────────┤                                     │
│ v  │ timeline (split below)        ├─────────────────────────────────────┤
│ i  │                               │ WAL-001.md (split below)            │
│ •  │                               │                                     │
├────┴───────────────────────────────┴─────────────────────────────────────┤
│ StatusBar                                                                │
└──────────────────────────────────────────────────────────────────────────┘
• = a view put away: parked in the ActivityBar with a dot, state kept. Search and Entities have no dot.
```

### Maximised and popped out

```
┌ main window ─────────────────────────────┐   ┌ popout window ──────────┐
│ TitleBar                                 │   │ Inspector               │
├──┬───────────────────────────────────────┤   │ (selection stays live   │
│A │ map (maximised: other groups hidden,  │   │  across windows)        │
│  │ Esc restores every size exactly)      │   │                         │
├──┴───────────────────────────────────────┤   │                         │
│ StatusBar                                │   └─────────────────────────┘
└──────────────────────────────────────────┘
```

### Mobile (under 768px)

```
┌──────────────────────────┐
│ TitleBar (case · find)   │
├──────────────────────────┤
│ Workspace: one group,    │
│ every visible view is a  │
│ tab                      │
├──────────────────────────┤
│ ActivityBar (bottom)     │
└──────────────────────────┘
```

There are no sheets or drawers on mobile either. The ActivityBar switches tabs, and going back to desktop width restores the previous arrangement.

### The fence

- **Every new thing is one of these:**
  - a view (a dockview panel);
  - an ActivityBar entry for a view;
  - an Inspector section;
  - a StatusBar item;
  - a command;
  - a mode preset.
- **Otherwise it waits** for a PR that changes this file, approved by Storm.
- **Every view must work in every placement:** any group, an edge group, floating, maximised and popped out, and at 390px. The fluid acceptance suite (BW-07-20) runs each registered view through all of them.
- **No drawers, sheets, slide-overs or side panels that open over content.** If it needs space, it's a view.
- **Only these overlays**, through the fences of the boundary check (BW-07-19):
  - CommandPalette;
  - Menu and context menu;
  - Popover (for small pickers only);
  - Tooltip;
  - Toast;
  - Dialog (for confirmations, permissions and cost confirmations only).
- **No floating chrome.** No second toolbar row, no floating action buttons, and no chat panel. Agent work is the Runs view in the layout tree (ADR-026).
- **No one-off components.** A component that isn't in 05-components needs a PR to the inventory first.

## Type and density

The tokens are in [04-design-tokens](04-design-tokens.md), and they land in M2.

- **Six sizes only:** 11, 12, 13, 14, 16 and 20px. **Two weights:** 400 and 600.
- **Fixed heights:** rows 22px, tabs 35px, title bar 44px (the replay's, BW-02-13), status bar 24px, palette items 32px. Nothing changes these heights.
- **Room to breathe in a pane about one thing** (the Inspector, a call): 20px at the sides, 24px between parts, one large name and one large figure, and everything else quiet. A part with nothing to say isn't drawn, and neither is an empty pane.
- **Hue is money, light is proof.** Green, coral and purple belong to money and jobs. How a thing is known is told by brightness and how whole the mark is: observed bright and full, derived sand and half full, hypothesis amber and empty (in the graph their links are solid, dashed and dotted). Red is only for what is cited and missing. Nothing supporting is blue in Burn's own theme.
- **4px grid.** Elsewhere pane padding is 8px vertical and 12px horizontal, the tree indents 12px per level, and the icon-to-label gap is 6px.
- **Monospace with tabular digits** for addresses, signatures, tx IDs, source IDs, amounts and timestamps. Always.
- **Truncation:**
  - Addresses and IDs use the middle ellipsis (`GeUn…a1F3`, 4 + 4) with the full value in the tooltip and copy.
  - Labels use an end ellipsis.
  - Nothing wraps inside a row.
- **Numbers** are right-aligned in tables. SOL shows 3 decimals in tables, and USD shows 2. The Inspector cuts an amount to a glance, marks the cut with an ellipsis, never rounds, and gives all of it in the title. Negative flows use `--danger` and a minus sign, never colour alone.

## Third-party pieces wear our tokens

| Library | Skin | Checked by |
|---|---|---|
| dockview | `themes/skins/dockview.css` (maps its `--dv-*` variables to ours, including sashes, drop overlays, floating and popout groups) | Theme coverage test with a Workspace open |
| CodeMirror 6 | `themes/skins/codemirror.ts` (one EditorView theme for code, one for notes, and one HighlightStyle) | Coverage |
| Radix | Styled only through our atoms and molecules | Coverage |
| sonner (toasts) | `themes/skins/sonner.css` | Coverage |
| sigma | `themes/skins/sigma.ts` (reads `tokens.js`, updates on `themechange`) | Map screenshot per theme |
| visx / d3 | `themes/skins/visx.ts` (axis, grid and tooltip props from tokens) | Chart screenshots per theme |

Lint covers them all:
- stylelint `declaration-strict-value` on colour, background, border, fill, stroke, font-*, line-height, margin, padding, gap, radius, shadow, transition and z-index. Values must be `var(--…)`, `0`, `inherit`, `currentColor` or `transparent`.
- Biome bans inline `style` with literal colours.
- A unit test greps skins for hex values.

## Motion, focus and hover

- **Durations:**
  - Hover and press take 100ms.
  - The focus ring takes 120ms.
  - Panel collapse and expand take 140ms.
  - Nothing goes above 150ms.
- **Easing:** `--ease`, with no springs, bounces or parallax.
- **What animates:** only opacity, colour and transform. Width and height never animate. Collapsing animates a transform, and the final size snaps.
- **Resizing and layout changes never animate and never cause a layout jump.**
  - Sizes come from saved fractions.
  - Pane content uses `contain: layout paint`.
  - Charts re-render on `ResizeObserver` after the drag ends, and during the drag they scale with a CSS transform.
  - Playwright asserts a CLS of 0 during a 300px drag.
- **Hover** is a `--hover-bg` fill, with no border, shadow or lift.
- **Selection** is `--selection-bg`, plus `--selection-bg-inactive` when the pane isn't focused.
- **Focus** is a `--focus-width` (1px) `--focus-ring` outline with `--focus-offset` (-1px), shown on `:focus-visible` only and never removed.
- **Disabled** is `--opacity-disabled` with `cursor: default`. Disabled items still get a tooltip saying why.
- **Loading:** nothing shows for the first 300ms. After that, a skeleton or spinner appears.
- **Interactive atoms** (Button, IconButton, Link, Slider, Checkbox, Switch) have stories for hover, focus, active and disabled, and they're snapshotted. Every other component gets exactly the states its 05-components row lists; the inventory wins.
- **Reduced motion** sets every duration to 0. Map replay then shows event order without particles.

## Performance budgets

These are measured in CI by `perf.yml` on a fixed Chromium profile and posted as an artifact. A regression of more than 10%, and of more than a frame (or 4ms of main-thread work, or what a benchmark's own README says), fails the build: one commit measured twice differs by that much.

A frame counts when the GPU has finished it (BW-06-43). The browser goes on asking a page for frames while the GPU falls seconds behind, so a p95 frame alone can pass on a view that lags.

| Metric | Budget |
|---|---|
| Map pan or zoom, 5,000 nodes / 20,000 edges | p95 frame ≤ 16.7ms |
| Map replay | p95 frame ≤ 33ms |
| Map or graph, pan or zoom, the launch desk and the case the app opens | the GPU has finished p95 of frames within 50ms of their start |
| Dragging the busiest hub of the case the app opens | the GPU has finished p95 of frames within 60ms of their start |
| Any hover, press or drag on the case the app opens | the page never goes more than 200ms without a frame |
| Map idle | 0 paints per second |
| Map open (fixture to first frame) | < 1s, with layout from cache |
| Theme switch | < 100ms visible, no remount, no dock reflow |
| Knowledge-graph full build, launch-desk fixture (~25k nodes, ~120k edges) | < 1.5s in a worker, main thread never blocked > 50ms |
| Knowledge-graph full build, 50k nodes / 250k edges synthetic | < 4s in a worker |
| Incremental update (one note or one receipt file changed) | < 50ms to updated query results |
| Query: depth-2 neighbourhood with filters | < 20ms |
| Index memory, launch-desk fixture | < 250MB |
| GraphView global, 20k nodes / 60k edges | pan/zoom p95 ≤ 16.7ms, idle 0 paints |
| GraphView local depth 2 | opens in < 100ms |
| GraphView filter or colour-group change | re-render < 100ms |
| Selection sync across Graph, Map, Inspector and popouts | < 16ms in-window, < 50ms to a popout |
| Layout actions (split, move, hide/show, maximise) | next frame, CLS 0 |
| Layout restore from envelope on reload | < 150ms after the index is ready |
| Palette open to first result | < 50ms on 10k files |
| Shell JS first load | ≤ 350KB gzipped. Viewers, grammars and viz load lazily per tab |
| Fonts | ≤ 120KB total |
| Tree, 10,000 rows | Scroll p95 ≤ 16.7ms (virtualised) |

## Fixtures: real shape, never tidy

`packages/fixtures` generates them from a seed, so they're reproducible and never contain private case data.

**The launch-desk fixture** (the default demo):
- 76 desk wallets, about 1,400 outside co-signed wallets and 350 loaders;
- full 44-character base58 addresses;
- amounts from 0.000005 to 7,000 SOL as bigint lamports;
- five months of timestamps;
- missing receipts, contradictory observations and duplicate funders;
- an `agent-runs.jsonl` with about 2,000 calls.

**The worst-case fixture:**
- 120-character names and empty folders;
- a 10,000-row CSV and a 5MB JSON file;
- a note with 300 wikilinks, half of them unresolved;
- zero-value transfers;
- right-to-left text in a note.

**The crew fixture** (ADR-045):
- twelve launches, no creator used twice, eight of them paid for by one wallet two or three steps upstream;
- the false links: a payment after the launch, a service that pays everyone, and a creator with no funding on record.

Every screenshot test and every story that shows data uses one of these. Real private cases are only opened locally through FolderSource for manual checks, and they're never committed or screenshotted into the repo.
