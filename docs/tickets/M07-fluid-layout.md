# M07 · Fluid layout

Every view draggable, splittable, stackable, collapsible to the activity bar, maximisable, floatable and poppable; layout envelope per case and mode with migrations; a command and keybinding for every layout action.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-07-01 · Openers registry

- **Goal:** Map item types to viewers; opening a tree item creates or focuses a tab; preview tabs on single click.
- **Files touched:** `packages/shell/src/registries/openers.ts`
- **Depends on:** BW-02-08, BW-05-03
- **Acceptance:** Single click = preview (italic), double click = pinned; reopening focuses existing tab. Plus the Definition of Done.
- **Out of scope:** Viewers themselves (M8)
- **Estimate:** S

### BW-07-02 · TitleBar content

- **Goal:** Breadcrumbs, palette trigger (opens nothing until M6) and layout toggles in the TitleBar region.
- **Files touched:** `packages/shell/src/chrome/TitleBar/*`
- **Depends on:** Breadcrumbs (BW-07-C02), IconButton (BW-05-C07)
- **Acceptance:** Matches the wireframe; every button has a tooltip and a command. Plus the Definition of Done.
- **Out of scope:** Mode switch (M18)
- **Estimate:** S

### BW-07-03 · View state store

- **Goal:** Each view keeps its UI state (scroll, expanded rows, camera, filters) in a store keyed by `stateKey`, so unmounting a view never loses it. Heavy views (map, graph) register with `renderer: 'always'`.
- **Files touched:** `packages/shell/src/layout/view-state.ts`
- **Depends on:** BW-05-03
- **Acceptance:** Hide → show, move to another group, and pop out all restore scroll and filters exactly (test per view type). Plus the Definition of Done.
- **Out of scope:** Persisting view state across reloads beyond the layout envelope
- **Estimate:** S

### BW-07-04 · dockview tab adapter

- **Goal:** Map dockview header and tab props onto `TabStripProps`, and register TabStrip as the Workspace tab header. This is the only file where TabStrip meets dockview.
- **Files touched:** `packages/shell/src/chrome/Workspace/tab-adapter.tsx`, `packages/shell/src/chrome/Workspace/index.tsx`
- **Depends on:** BW-02-08, TabStrip (BW-07-C04), GroupActions (BW-07-C03)
- **Acceptance:** Every group uses TabStrip; `@burn/ui` has no dockview import (lint); adapter unit tests cover active, dirty, preview and overflow. Plus the Definition of Done.
- **Out of scope:** Drag behaviour (BW-07-05)
- **Estimate:** S

### BW-07-05 · Drag, drop and stack

- **Goal:** Drag any view tab into any group, onto an edge to split, or onto a tab strip to stack. Drop overlay skinned from tokens.
- **Files touched:** `packages/shell/src/layout/dnd.ts`, `packages/themes/src/skins/dockview.css`
- **Depends on:** BW-07-01, BW-07-04
- **Acceptance:** E2E: drag Explorer from the left group into the centre group, onto the right edge (split), and back; tab order and focus correct each time. Plus the Definition of Done.
- **Out of scope:** Custom drop zones beyond dockview's
- **Estimate:** S

### BW-07-06 · Collapse to the activity bar

- **Goal:** Hiding a view removes it from the tree and parks it in the ActivityBar with its last placement; showing it puts it back where it was. Empty groups close.
- **Files touched:** `packages/shell/src/layout/hide-show.ts`, `packages/shell/src/chrome/ActivityBar/*`
- **Depends on:** BW-07-03, ActivityBarItem (BW-05-C16)
- **Acceptance:** E2E: hide Inspector, reload, show it: it returns to the same group, index and size, with its state. Plus the Definition of Done.
- **Out of scope:** Auto-hide on blur
- **Estimate:** S

### BW-07-07 · Maximise group

- **Goal:** Toggle `maximizeGroup` for the active group; Esc or the same command restores.
- **Files touched:** `packages/shell/src/layout/maximise.ts`
- **Depends on:** BW-02-08
- **Acceptance:** E2E: maximise the map group, all other groups hidden; restore returns every size exactly. Plus the Definition of Done.
- **Out of scope:** Zen mode
- **Estimate:** XS

### BW-07-08 · Floating groups

- **Goal:** Float a group over the Workspace with `addFloatingGroup`, snap it back with a command.
- **Files touched:** `packages/shell/src/layout/float.ts`
- **Depends on:** BW-02-08
- **Acceptance:** E2E: float the timeline, move it, re-dock it; position persists in the layout JSON. Plus the Definition of Done.
- **Out of scope:** Multiple floating layers
- **Estimate:** S

### BW-07-09 · Popout windows (browser)

- **Goal:** Pop a group into its own browser window with `addPopoutGroup`; tokens, theme and selection stay live in the popout; closing it returns the group.
- **Files touched:** `packages/shell/src/layout/popout.ts`, `apps/web/popout.html`
- **Depends on:** BW-07-03
- **Acceptance:** E2E (Playwright multi-page): pop out the Inspector, select in the main window, the popout updates; close it, the group comes back. Plus the Definition of Done.
- **Out of scope:** Native windows (M22)
- **Estimate:** M

### BW-07-10 · Layout envelope and migrations

- **Goal:** `{schema, dockview: toJSON(), hidden, popouts}` saved per case and per mode in IndexedDB; numbered migrations `vN → vN+1`; failed restore falls back to the preset with a toast.
- **Files touched:** `packages/shell/src/layout/envelope.ts`, `packages/shell/src/layout/migrations/*.ts`
- **Depends on:** BW-07-06, BW-07-08, BW-07-09
- **Acceptance:** Unit test per migration on stored fixtures; corrupted JSON falls back without a crash; E2E: arrange, reload, identical layout. Plus the Definition of Done.
- **Out of scope:** Cloud sync
- **Estimate:** M

### BW-07-11 · Layout commands and keybindings

- **Goal:** Commands for every layout action: view.show/hide/toggle.<id>, group.splitRight/splitDown, group.moveLeft/Right/Up/Down, group.maximise, group.float, group.popout, group.close, layout.undo/redo, layout.reset. Default keybindings in `keybindings/defaults.json`.
- **Files touched:** `packages/shell/src/commands/layout.ts`, `packages/shell/src/keybindings/defaults.json`
- **Depends on:** BW-06-01, BW-06-02, BW-07-10
- **Acceptance:** Palette parity test lists every layout command; every one has a keybinding or an explicit `none` with reason; undo/redo walks the last 20 layout changes. Plus the Definition of Done.
- **Out of scope:** Mouse gestures
- **Estimate:** S

### BW-07-12 · Overlay allowlist check

- **Goal:** CI check that bans drawer and sheet libraries and only allows Dialog, Popover, Menu, Tooltip, Toast and CommandPalette in an allowlist of files.
- **Files touched:** `tools/overlay-check/**`, `.github/workflows/ci.yml`
- **Depends on:** BW-02-03
- **Acceptance:** Importing `vaul` or using Dialog in an unlisted file fails with the file named. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** XS

### BW-07-13 · Fluid layout acceptance suite

- **Goal:** One Playwright suite covering drag, split, stack, collapse, maximise, float, popout, restore after reload, keyboard-only layout changes, and a layout-slot swap between two test presets (reused by M18).
- **Files touched:** `apps/web/e2e/fluid.spec.ts`
- **Depends on:** BW-07-11
- **Acceptance:** All scenarios pass in Chromium; each scenario ends by asserting the serialised JSON, not just pixels. Plus the Definition of Done.
- **Out of scope:** Firefox/Safari popout
- **Estimate:** S

## Component tickets

### BW-07-C01 · TabItem (molecule)

- **Goal:** A view tab: icon, title, dirty dot, close button, italic preview state. Draggable to any group.
- **Files touched:** `packages/ui/src/molecules/TabItem/{TabItem.tsx,TabItem.module.css,TabItem.test.tsx,TabItem.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** FileIcon (BW-05-C01), Icon (BW-03-C03), Text (BW-02-C02), IconButton (BW-05-C07); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C02 · Breadcrumbs (molecule)

- **Goal:** Case › folder › file. Middle items collapse into a menu when it overflows.
- **Files touched:** `packages/ui/src/molecules/Breadcrumbs/{Breadcrumbs.tsx,Breadcrumbs.module.css,Breadcrumbs.test.tsx,Breadcrumbs.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Text (BW-02-C02), Icon (BW-03-C03), Menu (BW-05-C15); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C03 · GroupActions (molecule)

- **Goal:** Buttons in a group header: split, maximise, float, pop out, more (menu). Each one runs a layout command.
- **Files touched:** `packages/ui/src/molecules/GroupActions/{GroupActions.tsx,GroupActions.module.css,GroupActions.test.tsx,GroupActions.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** IconButton (BW-05-C07), Menu (BW-05-C15); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, disabled plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-07-C04 · TabStrip (organism)

- **Goal:** The custom dockview tab header: overflow menu, scroll, drag affordance, and the GroupActions slot.
- **Files touched:** `packages/ui/src/organisms/TabStrip/{TabStrip.tsx,TabStrip.module.css,TabStrip.test.tsx,TabStrip.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** TabItem (BW-07-C01), IconButton (BW-05-C07), Menu (BW-05-C15), GroupActions (BW-07-C03); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M
