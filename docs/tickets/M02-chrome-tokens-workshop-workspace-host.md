# M02 · Chrome, tokens, workshop, workspace host

Design tokens, Storybook workshop, boundary lint, fixed chrome (title, activity and status bars) and one dockview Workspace in the default arrangement with placeholder views.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-02-01 · packages/config shared configs

- **Goal:** Shared tsconfig, stylelint and dependency-cruiser configs.
- **Files touched:** `packages/config/{package.json,tsconfig.*.json,stylelint.config.mjs,depcruise.cjs}`, `apps/web/tsconfig.json` (extend the shared config only)
- **Depends on:** M1
- **Acceptance:** Every package extends these; no local overrides except `include`. Plus the Definition of Done.
- **Out of scope:** Writing the rules themselves (BW-02-03)
- **Estimate:** S

### BW-02-02 · packages/tokens source and build

- **Goal:** Typed token source, generated `tokens.css` and `tokens.js`.
- **Files touched:** `packages/tokens/src/*.ts`, `packages/tokens/scripts/build.ts`, `packages/tokens/package.json`
- **Depends on:** BW-02-01
- **Acceptance:** `pnpm --filter @burn/tokens build` writes `dist/tokens.css` with every token in 04-design-tokens; a snapshot test locks names. Plus the Definition of Done.
- **Out of scope:** Theme colours (M3 sets values; here only dark defaults)
- **Estimate:** M

### BW-02-03 · Boundary and style lint rules

- **Goal:** dependency-cruiser layer rules, Biome restricted imports, stylelint strict values.
- **Files touched:** `packages/config/depcruise.cjs`, `packages/config/stylelint.config.mjs`, `biome.json` overrides, `package.json` script `lint:boundaries`
- **Depends on:** BW-02-01
- **Acceptance:** Fixture violations in `tools/lint-fixtures/` each fail with the expected rule (including a molecule import cycle, via `no-circular`); real code passes. Plus the Definition of Done.
- **Out of scope:** Fixing violations in other tickets
- **Estimate:** M

### BW-02-04 · Fonts

- **Goal:** Self-host Plus Jakarta Sans and IBM Plex Mono (woff2, latin subset) with OFL notices.
- **Files touched:** `packages/tokens/fonts/*`, `NOTICE.md`
- **Depends on:** BW-02-02
- **Acceptance:** Fonts load with `font-display: swap`; total ≤ 120KB; NOTICE lists both. Plus the Definition of Done.
- **Out of scope:** Any other font
- **Estimate:** XS

### BW-02-05 · Component scaffolder

- **Goal:** `pnpm new:component <layer> <Name>` creates the six convention files from templates.
- **Files touched:** `tools/scaffold/**`, `package.json` script
- **Depends on:** BW-02-02
- **Acceptance:** Running it for `atoms Demo` creates the files; lint, typecheck and story render pass; `--dry-run` prints paths. Plus the Definition of Done.
- **Out of scope:** Generating real components
- **Estimate:** S

### BW-02-06 · Storybook workshop

- **Goal:** Storybook 10 + addon-vitest + addon-a11y + storybook-addon-vis, theme and viewport globals.
- **Files touched:** `apps/workshop/**`
- **Depends on:** BW-02-02, BW-02-05
- **Acceptance:** `pnpm workshop` opens; `pnpm test:stories` runs stories as tests in Chromium; a11y violations fail; snapshot baselines written to `__vis__/`. Plus the Definition of Done.
- **Out of scope:** Chromatic
- **Estimate:** M

### BW-02-07 · dockview skin

- **Goal:** Every dockview colour, size and border from tokens.
- **Files touched:** `packages/themes/src/skins/dockview.css`
- **Depends on:** BW-02-02
- **Acceptance:** stylelint clean; every `--dv-*` variable mapped to a token; theme coverage passes with the Workspace open (once BW-03-07 lands). Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-02-08 · Chrome and Workspace host

- **Goal:** TitleBar, ActivityBar and StatusBar as fixed chrome, and between them one dockview instance (the Workspace) holding the default arrangement: left edge group, centre group, right edge group, each with placeholder views.
- **Files touched:** `packages/shell/src/Frame.tsx`, `packages/shell/src/chrome/{TitleBar,ActivityBar,StatusBar,Workspace}/index.tsx`, `packages/shell/src/layout/default-arrangement.ts`, `apps/web/src/App.tsx`
- **Depends on:** Surface (BW-02-C01), Text (BW-02-C02), ScrollArea (BW-02-C05), BW-02-07
- **Acceptance:** Matches the default-arrangement wireframe in 08-guardrails; chrome sizes from tokens; every placeholder is a real dockview panel (drag works already); dockview imported only in `chrome/Workspace` and its skin (lint). Plus the Definition of Done.
- **Out of scope:** Layout persistence, popout, floating, commands (M7); real view content
- **Estimate:** M

### BW-02-09 · Edge-group toggles

- **Goal:** Ctrl+B and Ctrl+Alt+B show and hide the left and right edge groups via `api.setVisible`; the hidden group keeps its views and their state.
- **Files touched:** `packages/shell/src/layout/edge-toggles.ts`, `packages/shell/src/chrome/Workspace/*`
- **Depends on:** BW-02-08
- **Acceptance:** Toggling hides and restores the group at its previous size; a placeholder view's counter state survives hide/show; CLS 0 during the toggle. Plus the Definition of Done.
- **Out of scope:** General keybinding service (M6); persistence (M7)
- **Estimate:** S

### BW-02-10 · Mobile arrangement

- **Goal:** Under 768px the Workspace switches to a single group with every visible view as a tab, and the ActivityBar moves to the bottom and switches tabs. No sheets or drawers.
- **Files touched:** `packages/shell/src/layout/mobile.ts`, `packages/shell/src/chrome/ActivityBar/*`
- **Depends on:** BW-02-08
- **Acceptance:** Playwright at 390px matches the mobile wireframe; rotating back to desktop width restores the previous arrangement; selection survives. Plus the Definition of Done.
- **Out of scope:** Touch gestures beyond tap
- **Estimate:** S

### BW-02-11 · Frame screenshot tests

- **Goal:** Lock the frame at 1440 and 390 in light and dark default.
- **Files touched:** `apps/web/e2e/frame.spec.ts`
- **Depends on:** BW-02-09, BW-02-10
- **Acceptance:** Baselines committed; a 1px padding change fails the test. Plus the Definition of Done.
- **Out of scope:** Component-level snapshots (workshop does those)
- **Estimate:** XS

### BW-02-12 · Ticket scope check

- **Goal:** CI step that reads the ticket ID from the PR title, loads its Files touched list from docs/tickets, and fails if the diff touches anything else.
- **Files touched:** `tools/ticket-scope/**`, `.github/workflows/ci.yml`
- **Depends on:** BW-02-03
- **Acceptance:** A PR touching an unlisted file fails with the file named; `docs/intake/*.md` and generated snapshots are always allowed, and `pnpm-lock.yaml` is allowed for a ticket that changes dependencies. Plus the Definition of Done.
- **Out of scope:** Judging code quality
- **Estimate:** S

## Component tickets

### BW-02-C01 · Surface (atom)

- **Goal:** A box at one of four elevation levels. It's the only way to set a background and border.
- **Files touched:** `packages/ui/src/atoms/Surface/{Surface.tsx,Surface.module.css,Surface.test.tsx,Surface.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`
- **Depends on:** tokens; scaffolder BW-02-05; workshop BW-02-06
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in the default theme (BW-03-07 re-baselines it in all five themes) at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** XS

### BW-02-C02 · Text (atom)

- **Goal:** Text on the type scale, with no free font sizes.
- **Files touched:** `packages/ui/src/atoms/Text/{Text.tsx,Text.module.css,Text.test.tsx,Text.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`
- **Depends on:** tokens; scaffolder BW-02-05; workshop BW-02-06
- **Acceptance:** Stories for default, disabled plus `AllStates`; visual snapshot passes in the default theme (BW-03-07 re-baselines it in all five themes) at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-02-C03 · Mono (atom)

- **Goal:** Monospace text with tabular digits, for code-like values.
- **Files touched:** `packages/ui/src/atoms/Mono/{Mono.tsx,Mono.module.css,Mono.test.tsx,Mono.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`
- **Depends on:** tokens; scaffolder BW-02-05; workshop BW-02-06
- **Acceptance:** Stories for default, disabled plus `AllStates`; visual snapshot passes in the default theme (BW-03-07 re-baselines it in all five themes) at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-02-C04 · Separator (atom)

- **Goal:** A 1px rule between groups.
- **Files touched:** `packages/ui/src/atoms/Separator/{Separator.tsx,Separator.module.css,Separator.test.tsx,Separator.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`
- **Depends on:** tokens; scaffolder BW-02-05; workshop BW-02-06
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in the default theme (BW-03-07 re-baselines it in all five themes) at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** XS

### BW-02-C05 · ScrollArea (atom)

- **Goal:** A scroll container with thin token-coloured scrollbars (Radix ScrollArea).
- **Files touched:** `packages/ui/src/atoms/ScrollArea/{ScrollArea.tsx,ScrollArea.module.css,ScrollArea.test.tsx,ScrollArea.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`
- **Depends on:** tokens; scaffolder BW-02-05; workshop BW-02-06
- **Acceptance:** Stories for default, hover plus `AllStates`; visual snapshot passes in the default theme (BW-03-07 re-baselines it in all five themes) at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-02-C06 · VisuallyHidden (atom)

- **Goal:** Content for screen readers only.
- **Files touched:** `packages/ui/src/atoms/VisuallyHidden/{VisuallyHidden.tsx,VisuallyHidden.module.css,VisuallyHidden.test.tsx,VisuallyHidden.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`
- **Depends on:** tokens; scaffolder BW-02-05; workshop BW-02-06
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in the default theme (BW-03-07 re-baselines it in all five themes) at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** XS
