# Intake: replay theme values (Rugburn Dark and Rugburn Light)

- **Ticket:** BW-03-02 (Rugburn Dark and Rugburn Light, ADR-027)
- **Sources:** values only; no file is copied.
  - **L**: the Burn appearance layer, `burn-replay-study/candidate.css`, the
    `html[data-burn-review="burn"][data-burn-theme="rugburn"]` and `…[data-burn-theme="light"]`
    blocks and the light `.ws` overrides. Not in git, so pinned by hash: SHA-256
    `5d250ea9da4d39844b9ef8eab1225b7cf8a721aeb2eb63c91eb4ac4d6695461d` (the same file
    BW-02-13 used).
  - **T1**: rugburn-client `app/tokens-tier1.css` at `33d4a494e63102994a26e6a3d89f3afa01974691`.
  - **T2**: rugburn-client `app/tokens-tier2.css` at the same commit.
  - **CS**: rugburn-client `app/casefiles/kylie-2026-001/case-surface.css` at the same commit.
- **Purpose:** Replace the handbook's earlier warm Rugburn columns with the replay's cool
  dark and neutral paper light, so the two theme files ship the replay's look.
- **Provenance and licence:** rugburn-client and the appearance layer are Storm's own work
  (Apache-2.0 on entry, ADR-024). Only colour values cross over.
- **Destination:** the Rugburn Dark and Rugburn Light columns of `docs/04-design-tokens.md`
  (generated from the handbook source `gen/tokens.py`, `RUGBURN_DARK` and `RUGBURN_LIGHT`),
  then `packages/themes/src/themes/rugburn-dark.json` and `rugburn-light.json`, which copy
  those columns exactly.
- **Permitted changes:** Values in the two Rugburn columns. No token is added, renamed or
  removed; Burn Dark does not change.

## How each value was chosen

1. **Set by the replay.** Surfaces, lines, text, icons, focus and the evidence colours
   come straight from the layer (and, for Rugburn Dark's evidence, from the KYLIE case
   surface, which the rugburn theme does not override). Hover uses the raised surface and
   pressed controls the rail recess, as the layer's rules do in every theme.
2. **The current row.** As in Burn Dark (Storm, 2026-12-09), the current row gets the first
   fill from the panes toward text that meets 07's 1.3:1 selection rule against both the
   panes and the recessed centre. The replay's sunken fill stays for pressed controls.
3. **Neutrals the replay does not set.** Tokens such as `--border-strong`, the scrollbar
   thumbs, the map's node, edge and label, and the neutral syntax roles were warm greys.
   Each keeps its earlier place between `--surface-1` and `--text` (OKLab lightness), on
   this theme's own ramp, so it takes the theme's hue and keeps its contrast role.
4. **Kept.** Chromatic tokens the replay does not set keep their earlier values: the
   status colours and fills, `--receipt-missing`, the coloured syntax roles, every
   `--viz-cat-*`, `--viz-seq-1` to `--viz-seq-8`, the coloured `--viz-div-*`, every
   `--viz-group-*`, the coloured `--kind-*`. In Rugburn Light also `--accent-hover`,
   `--accent-fg` and `--viz-seq-9`, whose earlier values already match the layer's accent.
5. **Contrast.** The generator checks every 04 rule in all three columns. Where a value
   from step 1 or 3 missed a rule in Rugburn Light, it moved toward text in the smallest
   steps that pass; each such move is noted in the table.

## Changes made

### Rugburn Dark (43 tokens)

| Token | Before | After | Source |
|---|---|---|---|
| `--surface-0` | `#0e0d0c` | `#111216` | **L** `--study-chrome` (title bar, rail, dock) |
| `--surface-1` | `#141311` | `#15171b` | **L** `--study-working` (panes) |
| `--surface-2` | `#191816` | `#0e0f12` | **L** `--study-recess` (the map, recessed below the panes) |
| `--surface-3` | `#23211e` | `#1c1e23` | **L** `--study-raised` (layers, captions, the theme menu) |
| `--border` | `#2c2a26` | `#25282e` | **L** `--study-line` |
| `--hover-bg` | `#211f1c` | `#1c1e23` | L: hover fills use --study-raised |
| `--active-bg` | `#2a2824` | `#0b0c0f` | **L** `--study-rail-recess` (pressed rail item) |
| `--text` | `#e8e4de` | `#d7d9dd` | **L** `--study-text` |
| `--text-muted` | `#b0aaa1` | `#9c9fa6` | **L** `--study-muted` |
| `--text-faint` | `#9a948b` | `#9c9fa6` | follows --text-muted; the layer has two text tiers |
| `--icon-fg` | `#a8a29a` | `#878c96` | **L** `--study-icon` |
| `--icon-fg-active` | `#e8e4de` | `#d7d9dd` | L: icon hover colour is --study-text |
| `--accent` | `#e3a456` | `#ff9e5c` | **L** `--study-focus`; accent and focus share a value |
| `--focus-ring` | `#e3a456` | `#ff9e5c` | **L** `--study-focus` |
| `--map-node-selected` | `#e3a456` | `#ff9e5c` | follows accent |
| `--drop-target-border` | `#e3a456` | `#ff9e5c` | follows accent |
| `--sash-active` | `#e3a456` | `#ff9e5c` | follows accent |
| `--drop-target-bg` | `#e3a4562e` | `#ff9e5c2e` | follows accent at the earlier alpha |
| `--sash` | `#2c2a26` | `#25282e` | follows border |
| `--ember` | `#ff751a` | `#ff751a` | **T1** `--ember-9` |
| `--map-edge-active` | `#ff751a` | `#ff751a` | follows ember |
| `--viz-seq-9` | `#ff751a` | `#ff751a` | **T1** `--ember-9`; the sequential ramp ends on ember |
| `--evidence-observed` | `#62c68c` | `#e6e6e6` | **CS** `--state-observed` (0 0% 90%) |
| `--evidence-derived` | `#6fb1f0` | `#9bacbf` | **CS** `--state-derived` (212 22% 68%) |
| `--evidence-hypothesis` | `#c69cf0` | `#e4ba58` | **CS** `--state-hypothesis` (42 72% 62%) |
| `--accent-hover` | `#edb66f` | `#ffb07c` | accent lifted 18% toward white (OKLab), as the earlier hover sat above accent |
| `--accent-fg` | `#1a1206` | `#0d0d0d` | **T2** `--chrome-accent-ink` (0 0% 5%): ink on the accent fill |
| `--border-strong` | `#45413b` | `#404347` | the earlier value's place between surface-1 and text (0.26), on this theme's ramp |
| `--scrollbar-thumb` | `#3a3733` | `#37393d` | the earlier value's place between surface-1 and text (0.21), on this theme's ramp |
| `--scrollbar-thumb-hover` | `#55504a` | `#4f5155` | the earlier value's place between surface-1 and text (0.34), on this theme's ramp |
| `--sash-hover` | `#6b5a42` | `#5a5c60` | the earlier value's place between surface-1 and text (0.40), on this theme's ramp |
| `--map-node` | `#a8a29a` | `#9a9da1` | the earlier value's place between surface-1 and text (0.72), on this theme's ramp |
| `--map-edge` | `#4a4641` | `#45474c` | the earlier value's place between surface-1 and text (0.29), on this theme's ramp |
| `--map-label` | `#c8c2b9` | `#b8babe` | the earlier value's place between surface-1 and text (0.86), on this theme's ramp |
| `--kind-note` | `#b0aaa1` | `#a2a4a8` | the earlier value's place between surface-1 and text (0.75), on this theme's ramp |
| `--kind-unresolved` | `#8a847c` | `#7f8185` | the earlier value's place between surface-1 and text (0.59), on this theme's ramp |
| `--viz-div-5` | `#4a4641` | `#45474c` | the earlier value's place between surface-1 and text (0.29), on this theme's ramp |
| `--syntax-comment` | `#948e85` | `#888a8e` | the earlier value's place between surface-1 and text (0.63), on this theme's ramp |
| `--syntax-variable` | `#e8e4de` | `#d7d9dd` | the earlier value's place between surface-1 and text (1.00), on this theme's ramp |
| `--syntax-operator` | `#bcb6ad` | `#adafb3` | the earlier value's place between surface-1 and text (0.81), on this theme's ramp |
| `--syntax-punctuation` | `#a8a29a` | `#9a9da1` | the earlier value's place between surface-1 and text (0.72), on this theme's ramp |
| `--selection-bg` | `#3a2d20` | `#2b2d31` | the first fill from the panes toward text that meets 07's 1.3:1 selection rule (as Burn Dark) |
| `--selection-bg-inactive` | `#2a2723` | `#23252a` | halfway between hover and the current-row fill |

### Rugburn Light (40 tokens)

| Token | Before | After | Source |
|---|---|---|---|
| `--surface-0` | `#eceae5` | `#efefed` | **L** `--study-chrome` (title bar, rail, dock) |
| `--surface-1` | `#f4f2ee` | `#f8f8f6` | **L** `--study-working` (panes) |
| `--surface-2` | `#fbfaf8` | `#e9e9e7` | **L** `--study-recess` (the map, recessed below the panes) |
| `--surface-3` | `#ffffff` | `#fdfdfb` | **L** `--study-raised` (layers, captions, the theme menu) |
| `--border` | `#e0dcd5` | `#d9d9d5` | **L** `--study-line` |
| `--hover-bg` | `#ebe7e1` | `#fdfdfb` | L: hover fills use --study-raised |
| `--active-bg` | `#e2ddd5` | `#dedfdd` | **L** `--study-rail-recess` (pressed rail item) |
| `--text` | `#1c1a17` | `#242426` | **L** `--study-text` |
| `--text-muted` | `#57524a` | `#55575c` | **L** `--study-muted`; moved from #57595e toward text to keep 4.5:1 on selection-bg |
| `--text-faint` | `#6b655c` | `#55575c` | follows --text-muted; the layer has two text tiers |
| `--icon-fg` | `#5c574f` | `#535860` | **L** `--study-icon` |
| `--icon-fg-active` | `#1c1a17` | `#242426` | L: icon hover colour is --study-text |
| `--accent` | `#b0440b` | `#b0440b` | **L** `--study-focus`; accent and focus share a value |
| `--focus-ring` | `#b0440b` | `#b0440b` | **L** `--study-focus` |
| `--map-node-selected` | `#b0440b` | `#b0440b` | follows accent |
| `--drop-target-border` | `#b0440b` | `#b0440b` | follows accent |
| `--sash-active` | `#b0440b` | `#b0440b` | follows accent |
| `--drop-target-bg` | `#b0440b1f` | `#b0440b1f` | follows accent at the earlier alpha |
| `--sash` | `#e0dcd5` | `#d9d9d5` | follows border |
| `--ember` | `#d9501a` | `#d9501a` | Storm, 2026-12-08: light keeps #d9501a for lines and marks |
| `--map-edge-active` | `#d9501a` | `#d9501a` | follows ember |
| `--evidence-observed` | `#1d7442` | `#27633e` | L .ws --state-observed (143 44% 27%) |
| `--evidence-derived` | `#1f60a3` | `#395c7f` | L .ws --state-derived (210 38% 36%) |
| `--evidence-hypothesis` | `#7a3fb8` | `#855200` | L .ws --state-hypothesis (37 100% 26%) |
| `--border-strong` | `#bdb6ab` | `#bebebd` | the earlier value's place between surface-1 and text (0.25), on this theme's ramp |
| `--scrollbar-thumb` | `#cdc7bd` | `#cfcfce` | the earlier value's place between surface-1 and text (0.17), on this theme's ramp |
| `--scrollbar-thumb-hover` | `#a9a296` | `#ababaa` | the earlier value's place between surface-1 and text (0.33), on this theme's ramp |
| `--sash-hover` | `#c9a888` | `#b6b6b6` | the earlier value's place between surface-1 and text (0.28), on this theme's ramp |
| `--map-node` | `#6b655c` | `#6f6f70` | the earlier value's place between surface-1 and text (0.61), on this theme's ramp |
| `--map-edge` | `#c8c2b8` | `#cacac9` | the earlier value's place between surface-1 and text (0.20), on this theme's ramp |
| `--map-label` | `#3a3631` | `#404042` | the earlier value's place between surface-1 and text (0.84), on this theme's ramp |
| `--kind-note` | `#57524a` | `#5c5c5d` | the earlier value's place between surface-1 and text (0.70), on this theme's ramp |
| `--kind-unresolved` | `#8f897f` | `#858586` | the earlier value's place between surface-1 and text (0.44), on this theme's ramp; moved from #929292 toward text to keep 3:1 on surface-2 |
| `--viz-div-5` | `#e2ddd5` | `#e4e4e2` | the earlier value's place between surface-1 and text (0.08), on this theme's ramp |
| `--syntax-comment` | `#6b655c` | `#69696a` | the earlier value's place between surface-1 and text (0.61), on this theme's ramp; moved from #6f6f70 toward text to keep 4.5:1 on surface-2 |
| `--syntax-variable` | `#1c1a17` | `#242426` | the earlier value's place between surface-1 and text (1.00), on this theme's ramp |
| `--syntax-operator` | `#4a463f` | `#505051` | the earlier value's place between surface-1 and text (0.76), on this theme's ramp |
| `--syntax-punctuation` | `#57524a` | `#5c5c5d` | the earlier value's place between surface-1 and text (0.70), on this theme's ramp |
| `--selection-bg` | `#ecceae` | `#cdcdcc` | the first fill from the panes toward text that meets 07's 1.3:1 selection rule (as Burn Dark) |
| `--selection-bg-inactive` | `#ebe6de` | `#e2e2e1` | halfway between hover and the current-row fill |

## Decisions and gaps

- **Light ember stays `#d9501a`** (Storm, 2026-12-08), for lines and marks: `#ff751a` is
  about 2.4:1 on light surfaces. The replay's light primary is darker,
  `hsl(21 88% 37%)` (about `#b1450b`), the same family as the light accent `#b0440b`.
  Raise this with Storm if the light ember should follow the replay exactly.
- **Ember appears only in** `--ember`, `--map-edge-active` and, in the two darks,
  `--viz-seq-9`, where the sequential ramp ends on it (as in Burn Dark).
- **Kind colours** still differ from the evidence colours, as in Burn Dark: the graph
  views (M6) settle them against the replay's map renderer.
- **Light muted text** moves two steps from the layer's `#57595e` to `#55575c` so it keeps
  4.5:1 on the current-row fill, as Burn Dark's muted did.

## Not brought in

The layer's hover stripe pattern, its `color-mix` layer-bank tones, tier-2 roles Burn's
tokens do not have (the status solid, mark and border ramps, chrome accent tints), and the
tier-1 colour ramps beyond the values named above.
