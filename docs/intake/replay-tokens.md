# Intake: replay token values

- **Ticket:** BW-02-13 (token reconciliation with the replay, ADR-027)
- **Sources:** values only; no file is copied.
  - **L**: the Burn appearance layer, `burn-replay-study/candidate.css`, the
    `html[data-burn-review="burn"]` block (Burn Dark). This file is not in git,
    so it is pinned by hash: SHA-256
    `5d250ea9da4d39844b9ef8eab1225b7cf8a721aeb2eb63c91eb4ac4d6695461d`.
  - **T1**: rugburn-client `app/tokens-tier1.css` at `33d4a494e63102994a26e6a3d89f3afa01974691`.
  - **CS**: rugburn-client `app/casefiles/kylie-2026-001/case-surface.css` at the same commit.
  - **F**: rugburn-client `app/layout.tsx` at the same commit (font roles).
- **Purpose:** Make Burn Dark, the replay's local default, the `:root` default
  before any component is ported, so every port starts from the replay's values.
- **Provenance and licence:** rugburn-client is Storm's own code (Apache-2.0 on
  entry). The appearance layer is Storm's replay study, also Storm's own work,
  treated the same way. Only colour values and font names cross over. The font
  files themselves are recorded in `docs/intake/fonts.md`.
- **Destination:** `packages/tokens/src/{color,type,size}.ts`; the Burn Dark
  column and the type and size tables of `docs/04-design-tokens.md`, generated
  from the handbook source `gen/tokens.py` (`BURN_DARK`).
- **Permitted changes:** Values and the one new token `--font-editorial`. No
  renamed or removed tokens. The Rugburn columns stay as they are until BW-03-02,
  except ember in Rugburn Dark (below).
- **Approval:** Storm approved the Burn Dark mapping, the 44px title bar, the
  evidence colours and the fonts on 2026-12-09.

## Changes made

### Colour: Burn Dark overrides (27 tokens)

| Token | Value | Source |
|---|---|---|
| `--surface-0` | `#0a0a0a` | L `--study-chrome`: `.ws-title`, `.ws-rail`, `.ws-dock` |
| `--surface-1` | `#121111` | L `--study-working`: `.ws-pane`, `.ws-drawer` |
| `--surface-2` | `#0d0d0d` | L `--study-recess`: `.ws` background, the map |
| `--surface-3` | `#1c1a18` | L `--study-raised`: `.ws-layers`, `.ws-caption`, the theme menu |
| `--border` | `#262424` | L `--study-line` |
| `--hover-bg` | `#1c1a18` | L: hover fills use `--study-raised` |
| `--active-bg` | `#050505` | L `--study-rail-recess`: pressed rail item |
| `--selection-bg` | `#2b2927` | Storm's choice, 2026-12-09: a lighter current-row fill that meets 07's 1.3:1 rule, instead of the layer's sunken `--study-rail-recess` |
| `--selection-bg-inactive` | `#232120` | between hover and the current-row fill (the replay has no unfocused pane) |
| `--text` | `#cccccc` | L `--study-text` |
| `--text-muted` | `#909090` | L `--study-muted` `#8c8c8c`, lifted four steps so muted text keeps 4.5:1 on the current-row fill |
| `--text-faint` | `#909090` | follows `--text-muted`; the layer has two text tiers |
| `--icon-fg` | `#7f7f7f` | L `--study-icon` |
| `--icon-fg-active` | `#cccccc` | L: icon hover colour is `--study-text` |
| `--accent` | `#de9d69` | L `--study-focus`; accent and focus share a value, as in the other themes |
| `--focus-ring` | `#de9d69` | L `--study-focus` |
| `--ember` | `#ff751a` | T1 `--ember-9`, the replay's `--primary` |
| `--evidence-observed` | `#e6e6e6` | CS `--state-observed` (`0 0% 90%`) |
| `--evidence-derived` | `#9bacbf` | CS `--state-derived` (`212 22% 68%`) |
| `--evidence-hypothesis` | `#e4ba58` | CS `--state-hypothesis` (`42 72% 62%`) |
| `--viz-seq-9` | `#ff751a` | T1 `--ember-9`; the sequential ramp ends on ember |
| `--map-node-selected` | `#de9d69` | follows accent, as in the other themes |
| `--map-edge-active` | `#ff751a` | T1 `--ember-9`; the active trace is ember |
| `--drop-target-bg` | `#de9d692e` | follows accent at the earlier alpha |
| `--drop-target-border` | `#de9d69` | follows accent |
| `--sash` | `#262424` | follows border |
| `--sash-active` | `#de9d69` | follows accent |

**Kept from the earlier dark values** (the replay sets nothing for them):
`--border-strong`, `--accent-hover`, `--accent-fg`, the four status colours
and their fills, `--receipt-missing`, every `--syntax-*`, `--viz-cat-*`,
`--viz-seq-1` to `--viz-seq-8`, `--viz-div-*` and `--viz-group-*`, `--map-node`,
`--map-edge`, `--map-label`, every `--kind-*`, `--sash-hover` and both
scrollbar thumbs. Each passes the 04 contrast rules on the new surfaces.

**Rugburn Dark:** `--ember`, `--map-edge-active` and `--viz-seq-9` become
`#ff751a` (Storm's ember decision, 2026-12-08). Nothing else in the Rugburn
columns changes here.

### Type and size

| Token | Before | After | Source |
|---|---|---|---|
| `--font-ui` | Plus Jakarta Sans | Geist | F `--font-rugburn-sans` |
| `--font-mono` | IBM Plex Mono | Geist Mono | F `--font-rugburn-mono` |
| `--font-editorial` (new) | | Plus Jakarta Sans | F `--font-rugburn-editorial`, the case question only |
| `--titlebar-height` | 36px | 44px | L `.ws { grid-template-rows: 44px … }` |

## Decisions and gaps

- **Selection follows the contrast rule, not the replay.** The replay marks the
  current row with a sunken fill (`#050505`, 1.08:1 against the panes), below
  07's 1.3:1 selection rule. Storm chose a lighter fill that meets it (2026-12-09):
  `#2b2927`, 1.30:1 against the panes and 1.34:1 against the centre. Muted
  `#8c8c8c` reaches only 4.31:1 on any fill that light, so muted moves to
  `#909090` (4.54:1). The sunken fill stays for pressed controls (`--active-bg`).
- **Map kind colours do not follow the evidence colours yet.** In the Rugburn
  columns `--kind-observation` and `--kind-hypothesis` equal the evidence
  colours. Burn Dark keeps the earlier kind colours because the replay's amber
  hypothesis (`#e4ba58`) sits next to `--kind-token` and `--kind-claim`. The
  graph views (M6) settle the kind colours against the replay's map renderer.
- **Weights:** the replay uses the variable Geist face and weights such as 550;
  Burn keeps its two weight tokens, 400 and 600.

## Not brought in

The layer's hover stripe pattern, its `color-mix` layer-bank tones and the
compact-layout sizes; they belong to the component ports. Rugburn Dark and Light
values from the layer (BW-03-02). The replay's tier-2 status, organism and chart
roles, which Burn's tokens do not have.

## Since then

- **Words and glyphs (BW-09-08, then BW-07-27).** BW-09-08 made the greys lighter and gave them the sand of
  the surfaces: `--text` `#e8e4de`, `--text-muted` `#a8a29a`. With more on screen they read as dusty brown
  (Storm, 2026-12-26), so they went back to neutral and kept the lightness: `--text` `#e4e5e7`,
  `--text-muted` `#a2a3a7`, `--text-faint` `#909196`, `--icon-fg` `#94959a`. The table above is what came
  from the replay; `docs/04-design-tokens.md` has what is in use.
