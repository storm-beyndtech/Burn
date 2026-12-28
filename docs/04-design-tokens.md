# 04 · Design tokens

Tokens are the only values a stylesheet, canvas or chart may use. They're written once in `packages/tokens/src/*.ts` and built into:
- `dist/tokens.css`, the CSS variables for components;
- `dist/tokens.js`, for canvas and WebGL code (sigma, visx);
- `dist/tokens.d.ts`, the types.

Themes only set **colour** tokens. Shadows change by polarity (dark or light), not by theme. Type, space, size, radius, motion, z, breakpoints and opacity are the same in every theme, which keeps every theme the same density.

If a value you need isn't here, open a token ticket. Never write a raw value.

## Colour (set per theme, see 07-themes)

Every colour token has an exact value in Burn Dark, Rugburn Dark and Rugburn Light below. Burn Dark is the M2 default (the values `tokens.css` ships before themes exist), settled against the replay by BW-02-13; M3's `burn-dark.json` copies it unchanged. The Rugburn columns are the replay's cool dark and neutral paper light, reconciled by BW-03-02 (`docs/intake/replay-themes.md` traces each value); `rugburn-dark.json` and `rugburn-light.json` copy them unchanged. Other themes set the same tokens with their own values. `#rrggbbaa` means hex with alpha.

The table is generated from `gen/tokens.py`, and the generator fails if any pair in the contrast rules (07-themes) drops below its minimum, so edit the data, not this table.

<!-- gen:colour -->
**Surfaces and lines**

| Token | Role | Burn Dark | Rugburn Dark | Rugburn Light |
|---|---|---|---|---|
| `--surface-0` | Chrome: title bar, activity bar, status bar | `#0a0a0a` | `#111216` | `#efefed` |
| `--surface-1` | Working panes: edge groups (left and right) | `#121111` | `#15171b` | `#f8f8f6` |
| `--surface-2` | Centre group content, editor background, the map, recessed below the working panes | `#0d0d0d` | `#0e0f12` | `#e9e9e7` |
| `--surface-3` | Raised: popovers, menus, palette, tooltips, floating groups | `#1c1a18` | `#1c1e23` | `#fdfdfb` |
| `--border` | Hairlines between groups and inside panes | `#262424` | `#25282e` | `#d9d9d5` |
| `--border-strong` | Input borders, focused pane outline | `#45413b` | `#404347` | `#bebebd` |
| `--hover-bg` | Row and button hover fill | `#1f1d1b` | `#1c1e23` | `#fdfdfb` |
| `--active-bg` | Pressed fill | `#050505` | `#0b0c0f` | `#dedfdd` |
| `--selection-bg` | Selected row and active tab | `#2b2927` | `#2b2d31` | `#cdcdcc` |
| `--selection-bg-inactive` | Selection when the pane isn't focused | `#232120` | `#23252a` | `#e2e2e1` |

**Text and icons**

| Token | Role | Burn Dark | Rugburn Dark | Rugburn Light |
|---|---|---|---|---|
| `--text` | Primary text | `#e4e5e7` | `#d7d9dd` | `#242426` |
| `--text-muted` | Secondary text and labels | `#a2a3a7` | `#9c9fa6` | `#55575c` |
| `--text-faint` | Placeholders and disabled text | `#909196` | `#9c9fa6` | `#55575c` |
| `--icon-fg` | Icons at rest | `#94959a` | `#878c96` | `#535860` |
| `--icon-fg-active` | Icons when active or hovered | `#e4e5e7` | `#d7d9dd` | `#242426` |

**Accent and status**

| Token | Role | Burn Dark | Rugburn Dark | Rugburn Light |
|---|---|---|---|---|
| `--accent` | The one accent: links, focus, primary button | `#de9d69` | `#ff9e5c` | `#b0440b` |
| `--accent-hover` | Accent hover | `#edb66f` | `#ffb07c` | `#943909` |
| `--accent-fg` | Text on an accent fill | `#1a1206` | `#0d0d0d` | `#ffffff` |
| `--focus-ring` | 1px focus outline | `#de9d69` | `#ff9e5c` | `#b0440b` |
| `--danger` | Error and destructive | `#f2766f` | `#f2766f` | `#b42318` |
| `--danger-bg` | Fill behind danger text | `#3a1d1b` | `#3a1d1b` | `#fbe4e1` |
| `--warning` | Warning | `#e8b84a` | `#e8b84a` | `#855600` |
| `--warning-bg` | Fill behind warning text | `#362a12` | `#362a12` | `#fbefd6` |
| `--success` | Success | `#62c68c` | `#62c68c` | `#1d7442` |
| `--success-bg` | Fill behind success text | `#15301f` | `#15301f` | `#dff3e6` |
| `--info` | Information | `#b9a7ee` | `#6fb1f0` | `#1f60a3` |
| `--info-bg` | Fill behind info text | `#2a2440` | `#142838` | `#e1edf9` |
| `--ember` | Brand. Active traces and navigation marks only | `#ff751a` | `#ff751a` | `#d9501a` |
| `--ember-tip` | The hot tip of what burns along a link in a replay; never text or a fill | `#ff9e46` | `#ff9e46` | `#e98827` |

**Evidence**

| Token | Role | Burn Dark | Rugburn Dark | Rugburn Light |
|---|---|---|---|---|
| `--evidence-observed` | EvidenceTag colour for observed. Always with its word or its letter | `#efe9e0` | `#e6e6e6` | `#27633e` |
| `--evidence-derived` | EvidenceTag colour for derived | `#c4ab8e` | `#9bacbf` | `#395c7f` |
| `--evidence-hypothesis` | EvidenceTag colour for hypothesis | `#e4ba58` | `#e4ba58` | `#855200` |
| `--receipt-missing` | Dashed outline for a missing receipt | `#f2766f` | `#f2766f` | `#b42318` |

**Syntax**

| Token | Role | Burn Dark | Rugburn Dark | Rugburn Light |
|---|---|---|---|---|
| `--syntax-keyword` | Keywords | `#c69cf0` | `#c69cf0` | `#7a3fb8` |
| `--syntax-string` | Strings | `#a9d08c` | `#a9d08c` | `#3d6b1f` |
| `--syntax-number` | Numbers | `#e8b06a` | `#e8b06a` | `#9a4f1c` |
| `--syntax-comment` | Comments | `#8e8f94` | `#888a8e` | `#69696a` |
| `--syntax-function` | Function names | `#8fd0b8` | `#7fb8f0` | `#1f60a3` |
| `--syntax-type` | Types | `#e6c07a` | `#e6c07a` | `#7a5600` |
| `--syntax-variable` | Variables | `#e4e5e7` | `#d7d9dd` | `#242426` |
| `--syntax-constant` | Constants | `#f0a07a` | `#f0a07a` | `#a0461b` |
| `--syntax-operator` | Operators | `#b6b7ba` | `#adafb3` | `#505051` |
| `--syntax-punctuation` | Punctuation | `#a2a3a7` | `#9a9da1` | `#5c5c5d` |
| `--syntax-tag` | Markup tags | `#f08a7a` | `#f08a7a` | `#b42318` |
| `--syntax-attribute` | Markup attributes | `#d9b07a` | `#d9b07a` | `#7a5a14` |

**Charts**

| Token | Role | Burn Dark | Rugburn Dark | Rugburn Light |
|---|---|---|---|---|
| `--viz-cat-1` | Categorical series 1 (colour-blind safe order) | `#e69f00` | `#e69f00` | `#b87400` |
| `--viz-cat-2` | Categorical 2 | `#56b4e9` | `#56b4e9` | `#0072b2` |
| `--viz-cat-3` | Categorical 3 | `#2fbf8f` | `#2fbf8f` | `#00855f` |
| `--viz-cat-4` | Categorical 4 | `#f0e442` | `#f0e442` | `#8a7a00` |
| `--viz-cat-5` | Categorical 5 | `#3a8fd6` | `#3a8fd6` | `#3a6fc4` |
| `--viz-cat-6` | Categorical 6 | `#e0703a` | `#e0703a` | `#c25000` |
| `--viz-cat-7` | Categorical 7 | `#cc79a7` | `#cc79a7` | `#a8467e` |
| `--viz-cat-8` | Categorical 8 | `#bbbbbb` | `#bbbbbb` | `#666666` |
| `--viz-seq-1` | Sequential ramp, low to high | `#1f1b17` | `#1f1b17` | `#fbf0e6` |
| `--viz-seq-2` | Sequential 2 | `#33261b` | `#33261b` | `#f7dcc4` |
| `--viz-seq-3` | Sequential 3 | `#4a311d` | `#4a311d` | `#f2c39d` |
| `--viz-seq-4` | Sequential 4 | `#63391d` | `#63391d` | `#eca775` |
| `--viz-seq-5` | Sequential 5 | `#7e421b` | `#7e421b` | `#e48a4f` |
| `--viz-seq-6` | Sequential 6 | `#9c4b17` | `#9c4b17` | `#d86c2e` |
| `--viz-seq-7` | Sequential 7 | `#bd5512` | `#bd5512` | `#c25118` |
| `--viz-seq-8` | Sequential 8 | `#df600c` | `#df600c` | `#a13d0e` |
| `--viz-seq-9` | Sequential 9 | `#ff751a` | `#ff751a` | `#7c2d0a` |
| `--viz-div-1` | Diverging ramp, out (1) to in (9); 5 is neutral | `#2b6cb0` | `#2b6cb0` | `#1f4e8a` |
| `--viz-div-2` | Diverging 2 | `#3f84c8` | `#3f84c8` | `#2f6cb0` |
| `--viz-div-3` | Diverging 3 | `#6aa2d8` | `#6aa2d8` | `#6a9bd0` |
| `--viz-div-4` | Diverging 4 | `#a3c3e3` | `#a3c3e3` | `#b3cde8` |
| `--viz-div-5` | Diverging 5 | `#4a4641` | `#45474c` | `#e4e4e2` |
| `--viz-div-6` | Diverging 6 | `#e8b48a` | `#e8b48a` | `#f0c3a0` |
| `--viz-div-7` | Diverging 7 | `#e08f5a` | `#e08f5a` | `#e2925e` |
| `--viz-div-8` | Diverging 8 | `#d26a30` | `#d26a30` | `#c9632a` |
| `--viz-div-9` | Diverging 9 | `#b84e14` | `#b84e14` | `#9c3c09` |
| `--viz-group-1` | GraphView colour group 1 (first-match rule colour) | `#e69f00` | `#e69f00` | `#b87400` |
| `--viz-group-2` | Colour group 2 | `#56b4e9` | `#56b4e9` | `#0072b2` |
| `--viz-group-3` | Colour group 3 | `#2fbf8f` | `#2fbf8f` | `#00855f` |
| `--viz-group-4` | Colour group 4 | `#f0e442` | `#f0e442` | `#8a7a00` |
| `--viz-group-5` | Colour group 5 | `#3a8fd6` | `#3a8fd6` | `#3a6fc4` |
| `--viz-group-6` | Colour group 6 | `#e0703a` | `#e0703a` | `#c25000` |
| `--viz-group-7` | Colour group 7 | `#cc79a7` | `#cc79a7` | `#a8467e` |
| `--viz-group-8` | Colour group 8 | `#9ad0c2` | `#9ad0c2` | `#3f8f80` |
| `--viz-group-9` | Colour group 9 | `#c9b37a` | `#c9b37a` | `#8a7340` |
| `--viz-group-10` | Colour group 10 | `#a58fd6` | `#a58fd6` | `#6a52b0` |
| `--viz-group-11` | Colour group 11 | `#e07a8f` | `#e07a8f` | `#c0405a` |
| `--viz-group-12` | Colour group 12 | `#8fbf5a` | `#8fbf5a` | `#5a8a2a` |

**Map and graph**

| Token | Role | Burn Dark | Rugburn Dark | Rugburn Light |
|---|---|---|---|---|
| `--map-node` | Node at rest | `#a8a29a` | `#9a9da1` | `#6f6f70` |
| `--map-node-selected` | Selected node | `#de9d69` | `#ff9e5c` | `#b0440b` |
| `--map-edge` | Edge at rest | `#4a4641` | `#45474c` | `#cacac9` |
| `--map-edge-active` | Edge on the active trace | `#ff751a` | `#ff751a` | `#d9501a` |
| `--map-current` | The calm dots that run along a picked path; never text or a fill | `#e4e5e7` | `#d7d9dd` | `#242426` |
| `--role-payer` | Role link: paid the fee for another wallet | `#44e4c9` | `#44e4c9` | `#1f9393` |
| `--role-signer` | Role link: signed for another wallet | `#e85eb4` | `#e85eb4` | `#8b184a` |
| `--role-cosigner` | Role link: co-signed with another wallet | `#8048e4` | `#8048e4` | `#c43df5` |
| `--job-money-in` | Job: money in | `#3ecf6a` | `#3ecf6a` | `#18792b` |
| `--job-pays-out` | Job: pays out | `#ff8f7a` | `#ff8f7a` | `#82301f` |
| `--job-passes-on` | Job: passes on | `#ff751a` | `#ff751a` | `#d9501a` |
| `--job-collects` | Job: collects | `#b583f2` | `#b583f2` | `#5f17b0` |
| `--job-end-of-trail` | Job: end of the trail | `#b43caa` | `#b43caa` | `#7f679c` |
| `--map-label` | Node labels | `#c2c3c6` | `#b8babe` | `#404042` |
| `--kind-note` | Default node colour: note | `#b0aaa1` | `#a2a4a8` | `#5c5c5d` |
| `--kind-wallet` | wallet | `#dd9a76` | `#56b4e9` | `#0072b2` |
| `--kind-token` | token | `#e6c07a` | `#e6c07a` | `#7a5600` |
| `--kind-tx` | tx | `#a58fd6` | `#a58fd6` | `#6a52b0` |
| `--kind-program` | program | `#2fbf8f` | `#2fbf8f` | `#00855f` |
| `--kind-observation` | observation | `#62c68c` | `#62c68c` | `#1d7442` |
| `--kind-hypothesis` | hypothesis | `#c69cf0` | `#c69cf0` | `#7a3fb8` |
| `--kind-receipt` | receipt | `#e8b06a` | `#e8b06a` | `#9a4f1c` |
| `--kind-claim` | claim | `#f0c070` | `#f0c070` | `#946200` |
| `--kind-unresolved` | unresolved (drawn hollow) | `#8a847c` | `#7f8185` | `#858586` |
| `--file-yellow` | Kind of file: data and JavaScript | `#cbcb41` | `#cbcb41` | `#86861a` |
| `--file-blue` | notes, Python and TypeScript | `#519aba` | `#519aba` | `#397a96` |
| `--file-green` | tables and shell scripts | `#8dc149` | `#8dc149` | `#5c8527` |
| `--file-pink` | queries | `#f55385` | `#f55385` | `#cc3b68` |
| `--file-purple` | pictures and YAML | `#a074c4` | `#a074c4` | `#8557ab` |
| `--file-red` | PDF | `#cc3e44` | `#cc3e44` | `#b8383d` |
| `--file-orange` | web pages and XML | `#e37933` | `#e37933` | `#b35a20` |
| `--file-grey` | archives, settings and Rust | `#6d8086` | `#6d8086` | `#5d6e75` |

**Layout**

| Token | Role | Burn Dark | Rugburn Dark | Rugburn Light |
|---|---|---|---|---|
| `--drop-target-bg` | Drop overlay fill while dragging a view | `#de9d692e` | `#ff9e5c2e` | `#b0440b1f` |
| `--drop-target-border` | Drop overlay outline | `#de9d69` | `#ff9e5c` | `#b0440b` |
| `--sash` | Resize handle between groups at rest (same as border) | `#262424` | `#25282e` | `#d9d9d5` |
| `--sash-hover` | Resize handle on hover | `#6b5a42` | `#5a5c60` | `#b6b6b6` |
| `--sash-active` | Resize handle while dragging | `#de9d69` | `#ff9e5c` | `#b0440b` |
| `--scrollbar-thumb` | ScrollArea thumb at rest (the track is transparent) | `#3a3733` | `#37393d` | `#cfcfce` |
| `--scrollbar-thumb-hover` | ScrollArea thumb on hover or drag | `#55504a` | `#4f5155` | `#ababaa` |

**Contrast rules the values pass** (WCAG ratio; checked by the generator now and by the M3 contrast test for every theme): accent on surface-1 ≥ 4.5; accent on surface-2 ≥ 4.5; accent on surface-3 ≥ 4.5; accent-fg on accent ≥ 4.5; danger on danger-bg ≥ 4.5; danger on surface-2 ≥ 4.5; ember on surface-2 ≥ 3; evidence-derived on surface-2 ≥ 3; evidence-hypothesis on surface-2 ≥ 3; evidence-observed on surface-2 ≥ 3; file-blue on surface-1 ≥ 3; file-green on surface-1 ≥ 3; file-grey on surface-1 ≥ 3; file-orange on surface-1 ≥ 3; file-pink on surface-1 ≥ 3; file-purple on surface-1 ≥ 3; file-red on surface-1 ≥ 3; file-yellow on surface-1 ≥ 3; focus-ring on surface-0 ≥ 3; focus-ring on surface-1 ≥ 3; focus-ring on surface-2 ≥ 3; focus-ring on surface-3 ≥ 3; icon-fg on surface-0 ≥ 3; icon-fg on surface-1 ≥ 3; icon-fg on surface-2 ≥ 3; icon-fg on surface-3 ≥ 3; info on info-bg ≥ 4.5; info on surface-2 ≥ 4.5; job-collects on surface-2 ≥ 3; job-end-of-trail on surface-2 ≥ 3; job-money-in on surface-2 ≥ 3; job-passes-on on surface-2 ≥ 3; job-pays-out on surface-2 ≥ 3; kind-claim on surface-2 ≥ 3; kind-hypothesis on surface-2 ≥ 3; kind-note on surface-2 ≥ 3; kind-observation on surface-2 ≥ 3; kind-program on surface-2 ≥ 3; kind-receipt on surface-2 ≥ 3; kind-token on surface-2 ≥ 3; kind-tx on surface-2 ≥ 3; kind-unresolved on surface-2 ≥ 3; kind-wallet on surface-2 ≥ 3; map-current on surface-2 ≥ 3; map-edge-active on surface-2 ≥ 3; map-label on surface-2 ≥ 3; map-node on surface-2 ≥ 3; map-node-selected on surface-2 ≥ 3; receipt-missing on surface-2 ≥ 3; role-cosigner on surface-2 ≥ 3; role-payer on surface-2 ≥ 3; role-signer on surface-2 ≥ 3; selection-bg on surface-1 ≥ 1.3; selection-bg on surface-2 ≥ 1.3; success on success-bg ≥ 4.5; success on surface-2 ≥ 4.5; syntax-attribute on surface-2 ≥ 4.5; syntax-comment on surface-2 ≥ 4.5; syntax-constant on surface-2 ≥ 4.5; syntax-function on surface-2 ≥ 4.5; syntax-keyword on surface-2 ≥ 4.5; syntax-number on surface-2 ≥ 4.5; syntax-operator on surface-2 ≥ 4.5; syntax-punctuation on surface-2 ≥ 4.5; syntax-string on surface-2 ≥ 4.5; syntax-tag on surface-2 ≥ 4.5; syntax-type on surface-2 ≥ 4.5; syntax-variable on surface-2 ≥ 4.5; text on active-bg ≥ 4.5; text on hover-bg ≥ 4.5; text on selection-bg ≥ 4.5; text on selection-bg-inactive ≥ 4.5; text on surface-0 ≥ 4.5; text on surface-1 ≥ 4.5; text on surface-2 ≥ 4.5; text on surface-3 ≥ 4.5; text-faint on active-bg ≥ 4.5; text-faint on hover-bg ≥ 4.5; text-faint on selection-bg ≥ 4.5; text-faint on selection-bg-inactive ≥ 4.5; text-faint on surface-0 ≥ 4.5; text-faint on surface-1 ≥ 4.5; text-faint on surface-2 ≥ 4.5; text-faint on surface-3 ≥ 4.5; text-muted on active-bg ≥ 4.5; text-muted on hover-bg ≥ 4.5; text-muted on selection-bg ≥ 4.5; text-muted on selection-bg-inactive ≥ 4.5; text-muted on surface-0 ≥ 4.5; text-muted on surface-1 ≥ 4.5; text-muted on surface-2 ≥ 4.5; text-muted on surface-3 ≥ 4.5; viz-cat-1 on surface-2 ≥ 3; viz-cat-2 on surface-2 ≥ 3; viz-cat-3 on surface-2 ≥ 3; viz-cat-4 on surface-2 ≥ 3; viz-cat-5 on surface-2 ≥ 3; viz-cat-6 on surface-2 ≥ 3; viz-cat-7 on surface-2 ≥ 3; viz-cat-8 on surface-2 ≥ 3; viz-group-1 on surface-2 ≥ 3; viz-group-10 on surface-2 ≥ 3; viz-group-11 on surface-2 ≥ 3; viz-group-12 on surface-2 ≥ 3; viz-group-2 on surface-2 ≥ 3; viz-group-3 on surface-2 ≥ 3; viz-group-4 on surface-2 ≥ 3; viz-group-5 on surface-2 ≥ 3; viz-group-6 on surface-2 ≥ 3; viz-group-7 on surface-2 ≥ 3; viz-group-8 on surface-2 ≥ 3; viz-group-9 on surface-2 ≥ 3; warning on surface-2 ≥ 4.5; warning on warning-bg ≥ 4.5.
<!-- /gen:colour -->

## Type

| Token | Value | Use |
|---|---|---|
| `--font-ui` | "Geist", system-ui, sans-serif | All UI text |
| `--font-mono` | "Geist Mono", ui-monospace, monospace | Addresses, IDs, amounts, code |
| `--font-editorial` | "Plus Jakarta Sans", system-ui, sans-serif | The case question in the title bar, and nothing else |
| `--text-xs` | 11px | Status bar, badges |
| `--text-sm` | 12px | Tree, tabs, tables, menus |
| `--text-md` | 13px | Body, inspector, palette |
| `--text-lg` | 14px | Pane titles |
| `--text-h2` | 16px | Markdown h2 and h3 |
| `--text-h1` | 20px | Markdown h1 |
| `--leading-ui` | 1.4 | Line height for every size from xs to h2 |
| `--leading-h1` | 1.3 | Line height for h1 |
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

Named uses (each is its own token, so components never pick a space step themselves):

| Token | Value |
|---|---|
| `--pane-pad-x` | `var(--space-3)` (12px) |
| `--pane-pad-y` | `var(--space-2)` (8px) |
| `--tree-indent` | `var(--space-3)` (12px) |
| `--icon-gap` | 6px (the one off-grid value, and it's deliberate) |

## Size

| Token | Value |
|---|---|
| `--row-height` | 22px (tree, list, table, menu item) |
| `--tab-height` | 35px |
| `--titlebar-height` | 44px |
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
| `--inspector-min` / `--inspector-width` / `--inspector-max` | 320px / 360px / 480px (the right side: narrowest, as it opens, widest) |
| `--palette-width` | 640px |
| `--prose-width` | 720px (the column a note is read in) |
| `--dot-size` | 6px (StatusDot) |
| `--scrollbar-size` | 8px (ScrollArea thumb and hit area) |
| `--spinner-sm` / `--spinner-md` | 12px / 16px |
| `--edge-observed` / `--edge-derived` / `--edge-hypothesis` | `none` (solid) / `4 3` / `1 3` (SVG and canvas dash arrays, in px) |

## Radius, border, shadow

| Token | Value |
|---|---|
| `--radius-control` | 4px |
| `--radius-popover` | 6px |
| `--radius-pane` | 0 (panes and tabs are square) |
| `--radius-pill` | 999px (badges, chips) |
| `--border-width` | 1px (the only width) |
| `--focus-width` | 1px |
| `--focus-offset` | -1px |

**Shadows** are the one non-colour value that changes with the theme, and they change by **polarity**, not by theme: every dark theme uses the dark value and every light theme the light value. `tokens.css` writes the dark value on `:root` and the light value under `[data-polarity="light"]`, which ThemeProvider sets (M3). Theme JSON files never set shadows. There's no other shadow or elevation token; stacking order is the Z tokens below.

<!-- gen:shadow -->
| Token | Use | Dark polarity | Light polarity |
|---|---|---|---|
| `--shadow-popover` | surface-3 only: popovers, menus, palette, tooltips, toasts, floating view groups. Docked panes never get a shadow | `0 8px 24px rgb(0 0 0 / 0.50), 0 0 0 1px rgb(0 0 0 / 0.35)` | `0 8px 24px rgb(28 26 23 / 0.14), 0 0 0 1px rgb(28 26 23 / 0.06)` |
| `--shadow-none` | Explicit no-shadow, for resets | `none` | `none` |
<!-- /gen:shadow -->

## Motion

| Token | Value |
|---|---|
| `--motion-fast` | 100ms (hover, press) |
| `--motion-base` | 120ms (focus ring, tab switch fade) |
| `--motion-panel` | 140ms (collapse or expand) |
| `--motion-icon` | 240ms (a view's icon, once, when the view comes into use) |
| `--motion-mark` | 7000ms (the loop of the Burn mark at the foot of the bar) |
| `--ease` | `cubic-bezier(0.2, 0, 0, 1)` |
| `--tooltip-delay` | 500ms (first tooltip) |
| `--tooltip-skip` | 800ms (after a tooltip closes, another opens instantly for this long) |
| `--feedback-duration` | 1200ms (how long an inline confirmation like "Copied" stays; it's a timer, not an animation) |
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

## Breakpoints

| Token | Value |
|---|---|
| `bp-mobile` | 768px. JS only (`tokens.js`), because CSS can't read variables in media queries. `shell/layout/mobile.ts` reads it and sets `data-layout="mobile"` on the Frame below it; stylesheets select on that attribute and never write a media query |

## Opacity

| Token | Value |
|---|---|
| `--opacity-disabled` | 0.45 |
| `--opacity-rest` | 0.75 (a view's icon in the bar while the view isn't in use) |
| `--opacity-preview-tab` | 0.85 (with italic) |
