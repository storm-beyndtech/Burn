# Intake: replay chrome

- **Ticket:** BW-02-14 (port the replay chrome, ADR-027)
- **Sources:** rules only; no file is copied.
  - rugburn-client `app/casefiles/kylie-2026-001/case/case-workstation.css` and
    `case-workstation.tsx` at `33d4a494e63102994a26e6a3d89f3afa01974691`.
  - The Burn appearance layer, `burn-replay-study/candidate.css` (SHA-256
    `5d250ea9da4d39844b9ef8eab1225b7cf8a721aeb2eb63c91eb4ac4d6695461d`), which puts
    `.ws-title`, `.ws-rail` and `.ws-dock` on `--study-chrome` and sets the 44px row.
  - Reference capture: `burn-replay-study/evidence/r17-burn-inspector-1440.png`.
- **Purpose:** The frame's three bars take the replay's look before any rail item,
  title content or status item is built on them.
- **Provenance and licence:** rugburn-client and the replay study are Storm's own
  work (Apache-2.0 on entry). Only layout rules cross over, rewritten with tokens.
- **Destination:** `packages/shell/src/chrome/{TitleBar,ActivityBar,StatusBar}/`,
  `packages/shell/src/Frame.module.css`, `apps/web/e2e/workspace.spec.ts`.
- **Permitted changes:** Every value becomes a token. No new component, prop or
  state (05-components lists none for the bars).
- **Approval:** Storm approved the Burn Dark mapping and the 44px title bar on
  2026-12-09 and asked for the replay port (ADR-027).

## Changes made

| Replay rule | Ported as |
|---|---|
| `.ws` `background: var(--study-recess)` | `Frame.module.css` background `--surface-2` (Burn Dark recess) |
| `.ws` `grid-template-rows: 44px …` (layer) | `--titlebar-height` 44px (BW-02-13) |
| `.ws-title` `background: --study-chrome`, `border-bottom: 1px --line` | TitleBar on Surface level 0, `border-block-end: --border-width --border` |
| `.ws-title` `display: flex; align-items: center; gap: .75rem; padding: 0 .75rem 0 .5rem` | a grid of three, so the button stands in the middle whatever the title is, `gap: --space-3`, `padding-inline: --space-4` (BW-07-10) |
| `.ws-title strong` editorial face, `.875rem`, weight 600, ellipsis | Text `size="lg"` (14px), semibold, truncate, `font-family: --font-editorial` |
| `.ws-title__id` mono muted | left out: the case's own title says which it is (BW-07-10). The button for the palette is ours; the replay has none |
| `.ws-rail` `background: --study-chrome`, `border-right: 1px --line` | ActivityBar on Surface level 0, `border-inline-end` |
| `.ws-rail` column, centred, `gap: .25rem`, `padding-top: .5rem` | column, centred, `gap: --space-1`, `padding-block-start: --space-2` |
| `.ws-dock` `background: --study-chrome`, `border-top: 1px --line` | StatusBar on Surface level 0, `border-block-start` |
| `.ws-status` mono, `.6875rem`, muted | StatusBar `font-family: --font-mono`, `--text-xs` (11px), `--text-muted` |

`apps/web/e2e/workspace.spec.ts` checks that the three bars use the chrome surface
and the line, that the status line is muted Geist Mono, and that the title uses
the editorial face, reading the colours back from the tokens.

## Not ported, on purpose

- The 64px `.ws-dock` with play control and case clock: that is the timeline view
  (M6), a dockview view, not chrome. The status line keeps the 24px row.
- The title's pane toggle, theme button and evidence-room link; the rail's items,
  active marker, badge and dot (ActivityBarItem, BW-07-C13); the animated
  rail-foot mark.
- Letter-spacing and the layer's 550 and 15px title: Burn has no letter-spacing
  token and keeps its 400/600 weights and type scale; the pinned replay's 14px/600
  title is used.
