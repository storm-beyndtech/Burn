# 04 · Design tokens

Tokens are the only values a stylesheet, canvas or chart may use. They're written once in `packages/tokens/src/*.ts` and built into:
- `dist/tokens.css`, the CSS variables for components;
- `dist/tokens.js`, for canvas and WebGL code (sigma, visx);
- `dist/tokens.d.ts`, the types.

Themes only set **colour** tokens. Type, space, size, radius, motion and z are the same in every theme, which keeps every theme the same density.

If a value you need isn't here, open a token ticket. Never write a raw value.

## Colour (set per theme, see 07-themes)

**Surfaces and lines**

| Token | Role |
|---|---|
| `--surface-0` | App background behind everything (title bar, activity bar) |
| `--surface-1` | Sidebar, inspector, status bar |
| `--surface-2` | Dock content, editor background |
| `--surface-3` | Raised: popovers, menus, palette, tooltips |
| `--border` | Hairlines between regions and inside panes |
| `--border-strong` | Input borders, focused pane outline |
| `--hover-bg` | Row and button hover fill |
| `--active-bg` | Pressed fill |
| `--selection-bg` | Selected row and active tab |
| `--selection-bg-inactive` | Selection when the pane isn't focused |

**Text and icons**

| Token | Role |
|---|---|
| `--text` | Primary text |
| `--text-muted` | Secondary text and labels |
| `--text-faint` | Placeholders and disabled text |
| `--icon-fg` | Icons at rest |
| `--icon-fg-active` | Icons when active or hovered |

**Accent and status**

| Token | Role |
|---|---|
| `--accent` | The one accent: links, focus, primary button |
| `--accent-hover` | Accent hover |
| `--accent-fg` | Text on an accent fill |
| `--focus-ring` | 1px focus outline |
| `--danger`, `--warning`, `--success`, `--info` | Status, each with a `-bg` variant |
| `--ember` | Brand. Active traces and navigation marks only |

**Evidence**

| Token | Role |
|---|---|
| `--evidence-observed`, `--evidence-derived`, `--evidence-hypothesis` | EvidenceTag colours. Always paired with a letter |
| `--receipt-missing` | Dashed outline for a missing receipt |
| `--edge-observed`, `--edge-derived`, `--edge-hypothesis` | Edge dash patterns by tier (solid, `4 3`, `1 3`). Theme-independent, so they live in `size.ts` |

**Syntax and charts**

| Token | Role |
|---|---|
| `--syntax-{keyword,string,number,comment,function,type,variable,constant,operator,punctuation,tag,attribute}` | 12 syntax colours for Shiki and CodeMirror |
| `--viz-cat-1` … `--viz-cat-8` | Categorical series, colour-blind safe order |
| `--viz-seq-1` … `--viz-seq-9` | Sequential ramp for heatmaps |
| `--viz-div-1` … `--viz-div-9` | Diverging ramp for in and out flows |
| `--map-node`, `--map-node-selected`, `--map-edge`, `--map-edge-active`, `--map-label` | Map and graph colours |
| `--viz-group-1` … `--viz-group-12` | GraphView colour groups |
| `--kind-note`, `--kind-wallet`, `--kind-token`, `--kind-tx`, `--kind-program`, `--kind-observation`, `--kind-hypothesis`, `--kind-receipt`, `--kind-claim`, `--kind-unresolved` | Default node colours by kind |
| `--drop-target-bg`, `--drop-target-border` | Drop overlay while dragging a view |
| `--sash`, `--sash-hover`, `--sash-active` | Resize handles between groups |

## Type

| Token | Value | Use |
|---|---|---|
| `--font-ui` | "Plus Jakarta Sans", system-ui, sans-serif | All UI text |
| `--font-mono` | "IBM Plex Mono", ui-monospace, monospace | Addresses, IDs, amounts, code |
| `--text-xs` | 11px / 1.4 | Status bar, badges |
| `--text-sm` | 12px / 1.4 | Tree, tabs, tables, menus |
| `--text-md` | 13px / 1.4 | Body, inspector, palette |
| `--text-lg` | 14px / 1.4 | Pane titles |
| `--text-h2` | 16px / 1.4 | Markdown h2 and h3 |
| `--text-h1` | 20px / 1.3 | Markdown h1 |
| `--prose-line` | 1.6 | Markdown paragraphs |
| `--weight-regular` | 400 | |
| `--weight-semibold` | 600 | The only other weight |
| `--numeric` | `tabular-nums` | Every number in the UI |

## Space (4px grid)

| Token | Value |
|---|---|
| `--space-0` | 0 |
| `--space-half` | 2px (icon nudges only) |
| `--space-1` | 4px |
| `--space-2` | 8px |
| `--space-3` | 12px |
| `--space-4` | 16px |
| `--space-5` | 20px |
| `--space-6` | 24px |
| `--space-8` | 32px |

Named uses:
- `--pane-pad-x` is `--space-3` and `--pane-pad-y` is `--space-2`.
- `--tree-indent` is `--space-3`.
- `--icon-gap` is 6px. It's the one off-grid value, and it's deliberate.

## Size

| Token | Value |
|---|---|
| `--row-height` | 22px (tree, list, table, menu item) |
| `--tab-height` | 35px |
| `--titlebar-height` | 36px |
| `--statusbar-height` | 24px |
| `--activitybar-width` | 48px |
| `--palette-item-height` | 32px |
| `--control-sm` | 24px (IconButton sm, small inputs) |
| `--control-md` | 28px (Button md, TextInput md) |
| `--icon-sm` | 14px |
| `--icon-md` | 16px |
| `--icon-lg` | 20px |
| `--icon-activity` | 24px (activity bar only) |
| `--sidebar-min` / `--sidebar-max` | 240px / 360px |
| `--inspector-min` / `--inspector-max` | 280px / 400px |
| `--palette-width` | 640px |

## Radius, border, shadow

| Token | Value |
|---|---|
| `--radius-control` | 4px |
| `--radius-popover` | 6px |
| `--radius-pane` | 0 (panes and tabs are square) |
| `--radius-pill` | 999px (badges, chips) |
| `--border-width` | 1px (the only width) |
| `--shadow-popover` | One shadow, for surface-3 only. Panes never get shadows |

## Motion

| Token | Value |
|---|---|
| `--motion-fast` | 100ms (hover, press) |
| `--motion-base` | 120ms (focus ring, tab switch fade) |
| `--motion-panel` | 140ms (collapse or expand) |
| `--ease` | `cubic-bezier(0.2, 0, 0, 1)` |
| `--tooltip-delay` | 500ms first, 0 after that within 800ms |
| `--loading-delay` | 300ms before showing a loading label |

`prefers-reduced-motion: reduce` sets every duration to 0ms.

## Z order

| Token | Value |
|---|---|
| `--z-base` | 0 |
| `--z-sticky` | 10 (sticky table headers) |
| `--z-dock-float` | 20 (floating view groups) |
| `--z-popover` | 50 |
| `--z-tooltip` | 60 |
| `--z-toast` | 70 |
| `--z-palette` | 80 |

## Opacity

| Token | Value |
|---|---|
| `--opacity-disabled` | 0.45 |
| `--opacity-preview-tab` | 0.85 (with italic) |
