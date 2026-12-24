# Intake: replay parts for the M6 components

- **Tickets:** BW-06-C01 to BW-06-C18 (port the replay, ADR-027)
- **Sources:** rules only; no file is copied.
  - rugburn-client `app/casefiles/kylie-2026-001/case/case-workstation.css`, `case-workstation.tsx`
    and `map-renderer.ts` at `33d4a494e63102994a26e6a3d89f3afa01974691`.
  - The Burn appearance layer, `burn-replay-study/candidate.css` (SHA-256
    `5d250ea9da4d39844b9ef8eab1225b7cf8a721aeb2eb63c91eb4ac4d6695461d`).
  - Reference captures: `apps/workshop/__reference__/<Component>/` (BW-03-07), at 1440 and 430 px in
    each frozen theme.
- **Purpose:** The M6 atoms, molecules and viz parts take the replay's look before the graph views
  are built on them.
- **Provenance and licence:** rugburn-client and the replay study are Storm's own work (Apache-2.0
  on entry). Only layout and style rules cross over, rewritten with tokens.
- **Destination:** `packages/ui/src/{atoms,molecules,organisms}/<Component>/`,
  `packages/viz/src/{parts,views}/<Component>/`.
- **Permitted changes:** Every value becomes a token; where the replay uses a size or weight the
  token scale lacks, the nearest token is used and named below. Props and states are 05-components'.

## Changes made

| Component | Replay rule | Ported as |
|---|---|---|
| Badge | `.ws-rail .ws-icon b`: 14px pill, `min-width: 14px`, `padding: 0 3px`, `border-radius: 7px`, primary fill, `700 9px/14px` mono | `--icon-sm` high and wide at least, `--space-1` padding, `--radius-pill`, `--ember` fill with `--accent-fg` for `accent`; `--text-xs` (11px, the smallest step) and `--weight-semibold` (Burn has no 700) |
| Badge (neutral) | the replay has only the primary badge | `--surface-3` fill, `--text-muted`, a hairline `--border` |
| IconButton | `.ws-icon`: 32px square, muted, hover shows the foreground on the hover fill; `.ws-title button[aria-label="Toggle pane"]` | `--control-sm` and `--control-md` squares, `--text-muted`, `--hover-bg` and `--text` on hover, `--active-bg` when pressed or on (`aria-pressed`) |
| TextInput | `.ws-note__text`: sunken fill, hairline, focus brings the strong line and a 2px primary edge on the leading side | `--surface-0`, `--border`, `--border-strong` on hover and focus, a `--space-half` (2px) leading edge in `--ember`; single line at the control heights |
| Timestamp | `.ws-readout` (`ws-mono ws-num`, foreground, .75rem) and `clockTime` (`MM-DD HH:MM:SS` from the ISO time, UTC) | `--font-mono`, `--numeric`, `--text`, `--text-sm`; `clock` keeps the replay's form, `abs` adds the year, and the zone label is always shown |
| Slider | no slider in the replay; the case clock `.ws-clock` (1px `line-strong` rail, primary head, 9px dot that turns primary at 1.5x) is the nearest | a `--border-width` rail in `--border-strong`, the chosen span in `--ember`, a `--dot-size` (6px, the token scale's dot) thumb that turns `--ember` at 1.5x while moved |
| SectionHeader | `.ws-drawer__section h3`: muted, `600 .6875rem/1` mono, `letter-spacing: .1em`, upper-case, count pushed to the end | `--text-muted`, `--font-mono`, `--text-xs`, `--weight-semibold`, the same `0.1em` tracking (the token scale has no tracking step); the count is plain text, as the replay has it (BW-09-08); the heading is a disclosure button |
| Toolbar | `.ws-layers`: raised strip, 1px subtle border, `gap: 1px`, `padding: 2px`, square | `--surface-3` (raised), `--border`, `--space-half` gap and inset (the nearest step); groups parted by a vertical Separator |
| Legend | no legend in the replay; the map reads its colours from tokens | muted small labels beside Swatches, in the replay's muted type |
| FilterGroup | `.ws-drawer__section h3` for the title, `.ws-link` rows (hover fill, small type) | the title as SectionHeader's; rows at `--row-height` with `--hover-bg`; a drawn box in `--ember` when checked |
| ColorGroupRow | no colour groups in the replay | built from the ported parts: a group Swatch, a small TextInput, three small IconButtons; the error reads in `--danger` |
| FilterChip | `.ws-layers button[aria-pressed="true"]`: foreground on the hover fill, 28px, `.75rem` | `--hover-bg`, `--text`, `--control-md`, `--text-sm`; a hairline that turns strong on hover; `--active-bg` while remove is held |
| FilterPanel | `.ws-drawer__section` spacing between sections | sections at `--space-3`, each a SectionHeader over its controls |
| VizTooltip | no chart readout in the replay; its drawer facts (`.ws-drawer dl`: muted terms, values right) | the Tooltip atom's raised surface (`--surface-3`, `--shadow-popover`, `--radius-popover`), muted labels, Mono tabular values aligned to the end |
| SubjectHeader | `.ws-drawer` head: the kind in tracked mono capitals, the name, the tier in a box, pin and close | the same order with the name at `--text-h1` or above and room around it; copy in place of pin, which Burn has no use for yet; the reason for a job under it |
| FlowSection | `.ws-drawer__section` FROM and TO: a dot, a name, a count in the heading | the same lists, with the job's colour in the dot, the amount and the number of transfers at the end, and two figures above them that the replay doesn't have |
| Scrubber | `.ws-dock` (play button, readout, clock), `.ws-readout` (8.4rem Mono), `.ws-clock__rail` (1px `line-strong` at 50%), `.ws-clock__head` (2px primary line, 8px dot) | IconButtons for play and step, the Timestamp atom's `clock` form, a `--border-width` rail in `--border-strong`, a `--space-half` ember head with a `--space-2` dot that grows 1.5x while scrubbing |
| VizAxis | no axis in the replay; its lines and small labels | the strong line for the axis and ticks, muted Mono labels at `--text-xs`; ticks from `d3-scale` |

### M7 part 1 (BW-07-C04 to C11)

| Component | Replay rule | Ported as |
|---|---|---|
| Button | `.ws-pane__action`: `.75rem` muted text in a 1px subtle box, foreground and strong line on hover | `secondary`: `--text-sm`, `--text-muted`, `--border`, then `--text` and `--border-strong`; the control heights. The other variants are the same box with the accent or danger tokens |
| ListRow | `.ws-link` (mark, words, small muted end, hover fill); `.ws-pane li button[data-active]` (fill and a 2px primary edge) | an Icon for the mark, `--hover-bg`, meta in Mono `--text-xs`; selected takes `--active-bg` and a `--space-half` edge in `--ember` |
| EmptyState | `.ws-pane__empty`: muted `.8125rem` words at the pane's top, with `.ws-pane__action` under them | `--text-md` words at the pane's padding, a faint Icon, a small secondary Button |
| Skeleton, LoadingState, ErrorState | none: the replay's case is built into its page | built from the ported parts, on `--surface-3`, `--surface-0` and `--danger` |

## Not ported, on purpose

- The replay's `!important` overrides on `.ws-icon`: they fought the page's own styles, which Burn
  doesn't have.
- The replay's colour transitions on hover (`transition: color .14s, background-color .14s`): a
  theme switch would animate them through colours no theme has, which the workshop's theme
  coverage test rejects. Hover changes colour at once.
- The clock head's glow (`box-shadow: 0 0 10px` in the signal glow): Burn has no glow token. A
  token ticket can add one; until then the head is the plain ember line and dot.
- The clock's density path, break bands and event markers: they draw a case's events, which the
  Scrubber's props don't carry. The timeline view (BW-06-C18) draws events on its own track.
