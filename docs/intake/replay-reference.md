# Intake: replay reference

- **Ticket:** BW-03-09 (replay reference intake, ADR-027)
- **Sources:** read only; this ticket copies nothing into the repo.
  - rugburn-client at `33d4a494e63102994a26e6a3d89f3afa01974691` (the pinned replay):
    - `app/casefiles/kylie-2026-001/case/case-workstation.tsx` (**W**) and `case-workstation.css` (**C**);
    - `app/casefiles/kylie-2026-001/case/analyst-pins.tsx` (**P**);
    - `app/casefiles/kylie-2026-001/case/map-renderer.ts` (**M**);
    - `components/intelligence/evidence-primitives.tsx` (**E**).
  - The Burn appearance layer in `burn-replay-study`, R17 handoff:
    - `candidate.css` (**S**), SHA-256 `5d250ea9da4d39844b9ef8eab1225b7cf8a721aeb2eb63c91eb4ac4d6695461d`;
    - `review.js` (**R**), SHA-256 `cd3465e374a58b32bb4c2b03703b8f0d5c05926751b554fe7336d47b2e5066f9`;
    - `WORKSTATION-HANDOFF.md`, the rules the layer follows.
- **Purpose:** Name, for every inventory row with a replay counterpart, the exact source a port ticket opens first (12-agent-rules, "Replay first"). Port tickets cite this note instead of searching the replay again.
- **Provenance and licence:** rugburn-client and the replay study are Storm's own code, Apache-2.0 on entry (ADR-024). No third-party code is involved; the replay's icons are Lucide (ISC), which Burn already takes through `@burn/icons` (NOTICE.md).
- **Destination:** none. Each port ticket writes its own intake note when it brings rules or code across, as `replay-chrome.md` did.
- **Permitted changes:** For the port tickets that follow: every value becomes a token; props and states come from 05-components, which wins where the replay differs; data comes from the case model and synthetic fixtures, never from the replay's case files.

Line numbers are at the pinned commit; selectors are in **C** unless another file is named.

## Already ported

| Inventory row | Replay source | Ported by |
|---|---|---|
| TitleBar | W 558–563 `.ws-title`; C 23–30; S `.ws-title` | BW-02-14 (`replay-chrome.md`) |
| ActivityBar | W 565–573 `.ws-rail`; C 32–35, 57; S `.ws-rail` | BW-02-14 |
| StatusBar | W 674, 698–704 `.ws-dock`, `.ws-status`; C 146, 159 | BW-02-14 |
| Workspace | W 557 `.ws` grid (pane, map, drawer, dock) | BW-02-08, BW-02-14 (as dockview groups, not a fixed grid) |
| Tooltip | W `title=` on every `.ws-icon`; R `installNodeTooltip` for the look only | BW-03-C02 |
| StatusBarItem | W 698 `.ws-status`; C 159 (mono, muted); C 21 `.ws-icon:hover` | BW-03-C04 |
| ThemeOption, theme picker | R `installThemePicker` (lines 10–100); S `.burn-theme-menu` (lines 159–189) | BW-03-C05, BW-03-07 |

Colours, type and spacing came across through `replay-tokens.md` and `replay-themes.md`.

## Atoms

| Inventory row | M | Replay source | What to take |
|---|---|---|---|
| Icon | 3 | W 5 (Lucide imports), sizes 11–15 | Already drawn from `@burn/icons`; the replay's sizes map to `--icon-sm`/`--icon-md` |
| IconButton | 6 | W 559, 567, 619, 627, 675; P 61–68 `PinButton`; C 20–21 `.ws-icon`, 95–97 | Square icon button, foreground on hover fill, `aria-pressed` for toggles (`.ws-drawer__pin[data-on]`) |
| Badge | 6 | W 570 `.ws-rail .ws-icon b`; C 57 | The rail's pinned count |
| Kbd | 7 | W 614 `.ws-layers kbd`; P 152 `.ws-pane__empty kbd`; C 54, 83 | Key caps for the layer numbers and the pin key |
| Mono | 2 | C 17 `.ws-mono`, 18 `.ws-num` | Ids, names and tabular numbers (already ported as Mono) |
| Text | 2 | C 19 `.ws-eyebrow`; C 119 `.ws-drawer h2`, 129 `h3` | The eyebrow and the drawer headings |
| Address | 9 | W 542–543 `.ws-link` name and short; W 644 `dt Address` | A name with its short address beside it, in mono |
| Timestamp | 6 | W 678 `.ws-readout`; C 147; W 48 `clockTime` | The clock read-out in mono tabular digits |
| EvidenceTag | 9 | E 15–44 `EvidenceLevelMark`, used by W 7 | Observed, derived and hypothesis as three distinct marks (solid, muted, dashed) |
| Link | 9 | C 29–30 `.ws-title a` | Quiet text link, foreground on hover |
| TextInput | 6 | P 70–114 `PinEditor` `.ws-note__text`; C 101–108 | Plain multi-line note field and its placeholder |

## Molecules

| Inventory row | M | Replay source | What to take |
|---|---|---|---|
| ActivityBarItem | 7 | W 565–573; C 33–35 (`[data-active]` marker), 57 (count) | Icon button with the active edge marker and a count |
| ListRow | 7 | W 580–590 `.ws-pane li button`; C 41–52; P 145–152 | Meta line (toned), title, optional note, pinned mark, `[data-active]` |
| SectionHeader | 6 | W 537–538, 656–657; P 121–123; C 128–130 | Icon, label and a mono count |
| PaneHeader | 9 | W 576 `.ws-pane h2`; W 624–628 drawer head with pin and close; C 39, 94–98 | The pane title; the drawer's actions at its end |
| EmptyState | 7 | P 151–152 `.ws-pane__empty`; C 53–54 | One line that says what to do, with the key |
| Toolbar | 6 | W 613–620 `.ws-layers`; C 80–84 | One row of toggles and an icon action |
| FilterChip | 6 | W 614–617 `.ws-layers button[aria-pressed]`; C 81–83 | A toggle with its number key |
| FilterGroup | 6 | W 613 `role="group" aria-label="Layers"` | The labelled set of layer toggles |
| PropertyRow | 9 | W 643–650 `.ws-drawer dl`; C 123–126 | Term and mono value pairs |
| EntityChip | 9 | W 540–544 `.ws-link`; C 131–138 | An entity that opens on click, its kind as a dot (`i[data-kind]`) |
| ClaimRow | 9 | W 659–662 `.ws-cite`; C 140–144 | A cited item: toned id, then its title; opens the item |
| SegmentedControl | 13 | P 70–114 `.ws-note__stance`; C 115–118 | The supports / weakens stance choice (`aria-checked`) |
| Callout | 8 | `evidence/evidence-primitives.tsx` 75 `EvidenceNote` (under `app/casefiles/kylie-2026-001/`) | A labelled note, muted or danger |
| Popover | 7 | R 19–23, S 164–189 `.burn-theme-menu` | The small raised, bordered picker anchored to its trigger |

## Organisms, viz and views

| Inventory row | M | Replay source | What to take |
|---|---|---|---|
| PropertiesSection | 9 | W 638–651 (node selection) | Eyebrow role, mono name, then the property list |
| ClaimsSection | 9 | W 655–666 "In the case" | Cited items for the selected entity, with a count |
| BacklinksSection | 9 | P 116–131 `TiedNotes` | The analyst notes tied to this item |
| FilterPanel | 6 | W 613–620 `.ws-layers` | Layer toggles over the map, numbered 1–5 |
| OperationMap | 6 | M (all: `readPalette`, `buildScene`, `hitTest`, `drawMap`); W 595–611 canvas, keyboard and caption; C 66–72 | The map's scene, lanes, hit test, palette read from CSS, keyboard walk and live caption |
| VizTooltip | 6 | W 610 `.ws-caption`; C 72–78; R `installNodeTooltip` (look only) | The hover read-out on the map |
| Scrubber | 6 | W 679–697 `.ws-clock`; C 148–158 | Density path, rail, folded breaks, head and event ticks; `role="slider"` |
| TimelineView | 6 | W 674–697 `.ws-dock` with play control | Play/pause, read-out and the scrubber as one view (a dockview view, not chrome) |
| Inspector | 9 | W 623–670 `.ws-drawer`; C 87–144; W 534–547 `nodeList` (the From and To wallet sections, capped at `LIST_CAP`, W 42, with "+n more on the map") | Selection header, properties, sections; it becomes a view, not a drawer (08-guardrails) |
| Unresolved | 9 | W 16–22 `PANES` threads, corrections, disputes; W 575–592 | The open-threads and disputes lists |
| AnalystLog | 11 | P 26–53 `usePins`, 133–163 `PinnedPane`, 70–114 `PinEditor` | Pinned items newest first, notes, ties and stance, copy-out |
| Investigate (mode) | 13 | W 557 `.ws` arrangement: rail, pane, map, drawer, dock | The default arrangement of views the replay shows |

The replay's hypotheses pane (W 17) has no inventory row of its own; it is a ListRow list in a view still to be named. Listed under Handbook issues in the M3 pull request rather than mapped here.

## Rows with no replay counterpart

Every other row in 05-components has no counterpart at the pinned commit (for example FileTree, CommandPalette, TabStrip, the viewers, DataTable, Entities, Runs, Guide) and is built from the handbook alone. The dockview tab strip, sash and floating groups replace the replay's fixed grid and `.ws-pane__grip` resize (W 592; C 63–64).

## Excluded on purpose

The replay's development adapter hooks. None of them is a reference, and none may be ported:

- `burn-replay-study/server.mjs` (SHA-256 `720aa61ab30afa20a6f33232f2163a17c7ade2fa2c9c78420db4c40460e65ea4`): a local proxy on `127.0.0.1:4619` in front of the Next dev server that rewrites `_next/static/chunks` to add a palette listener (`burn-study:theme`) and a hover bridge (`data-burn-node-hover`). The production map subscribes to the provider's `themechange` event instead (07-themes; handoff rule "no patched dev bundle").
- R `installThemePicker`, `mirrorOriginalNarrowRules`, `installNodeTooltip` and `attachReview` (`refit`, `padCompactFit`, `syncRail`): DOM injected into the replay. Only their look and keyboard rules are references, as listed above.
- W's page `case/page.tsx` 16–21 `stress()`: development-only tiling through `?stress=`.
- The query switches `?theme=` and `?appearance=original`.
- The case data: `lib/cases/kylie-2026-001/case-data.json`, `lib/cases/load-case.server.ts` and `lib/cases/workstation-view.ts`. Data is never copied; fixtures are synthetic (12-agent-rules, Safety). Captures of the replay (BW-03-10) show only the KYLIE subset Storm approves for publication.
- The evidence room (`app/casefiles/kylie-2026-001/evidence/`) and the investigation page (`investigate/page.tsx`, `components/intelligence/investigation-composition-proof.tsx`): a public reading surface, not the workstation. Only `EvidenceLevelMark` and `EvidenceNote` are mapped from it.
