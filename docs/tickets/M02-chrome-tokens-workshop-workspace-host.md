# M02 · Chrome, tokens, workshop, workspace host

Design tokens reconciled with the replay (Burn Dark default, ember `#ff751a`, the replay fonts), Storybook workshop, boundary lint, the ticket-scope check, and the fixed chrome ported from the replay (title, activity and status bars) around one dockview Workspace in the default arrangement with placeholder views (ADR-027).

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

- **Goal:** Typed token source for every token in 04-design-tokens (Rugburn Dark colour values as the defaults, dark shadows on `:root`, light shadows under `[data-polarity="light"]`), built into `tokens.css`, `tokens.js` and `tokens.d.ts`.
- **Files touched:** `packages/tokens/{package.json,tsconfig.json}`, `packages/tokens/src/*.ts`, `packages/tokens/scripts/build.ts`, `packages/tokens/test/**`
- **Depends on:** BW-02-01
- **Acceptance:** `pnpm --filter @burn/tokens build` writes `dist/tokens.css`, `dist/tokens.js` and `dist/tokens.d.ts`; the build script runs with `node --experimental-strip-types` (no tsx or ts-node dependency); Vitest is the only devDependency (ADR-023); a test in `packages/tokens/test/` compares every name and value with the 04 tables (colour, shadow, type, space, size, radius, motion, z, breakpoints, opacity) and fails on any difference; a snapshot locks the names. Plus the Definition of Done.
- **Out of scope:** Light colour values and other themes (M3); any token not in 04
- **Estimate:** M

### BW-02-03 · Boundary and style lint rules

- **Goal:** dependency-cruiser layer rules, Biome restricted imports (the library fences in 02-architecture, including dockview only in `shell/chrome/Workspace` and the themes skin), stylelint strict values, and fixtures proving each rule fails.
- **Files touched:** `packages/config/depcruise.cjs`, `packages/config/stylelint.config.mjs`, `biome.json`, `package.json` (scripts `lint:boundaries` and `lint:styles`, both added to `check`; devDependencies below), `tools/lint-fixtures/**`
- **Depends on:** BW-02-01
- **Acceptance:** Dependencies: `dependency-cruiser` (ADR-014), `stylelint` and `stylelint-declaration-strict-value` (ADR-005), pinned per 12-agent-rules; each fixture in `tools/lint-fixtures/` fails with its expected rule (layer, molecule cycle via `no-circular`, library fence, raw value), checked by `tools/lint-fixtures/run.mjs`; `pnpm check` on the real code passes. Plus the Definition of Done.
- **Out of scope:** Fixing violations in other tickets
- **Estimate:** M

### BW-02-04 · Fonts

- **Goal:** Self-host Plus Jakarta Sans and IBM Plex Mono (woff2, latin subset, weights 400 and 600) with OFL notices. Take the latin woff2 files from the official Fontsource packages (`@fontsource/plus-jakarta-sans`, `@fontsource/ibm-plex-mono`) fetched once with `npm pack`; they are not added as dependencies, and `docs/intake/fonts.md` records the package versions and the OFL.
- **Files touched:** `packages/tokens/fonts/**` (woff2 files and `fonts.css`), `packages/tokens/package.json` (export `./fonts.css`), `NOTICE.md`
- **Depends on:** BW-02-02
- **Acceptance:** `packages/tokens/fonts/fonts.css` declares each face with `font-display: swap`; the woff2 files total ≤ 120KB; NOTICE lists both with the OFL. Plus the Definition of Done.
- **Out of scope:** Any other font or weight
- **Estimate:** XS

### BW-02-05 · Storybook workshop

- **Goal:** Storybook 10 + addon-vitest + addon-a11y in `apps/workshop`, with the built-in Vitest screenshot comparison, theme and viewport globals, reading stories from `packages/*/src/**/*.stories.tsx`.
- **Files touched:** `apps/workshop/**`, `package.json` (scripts `workshop` and `test:stories`), `turbo.json` (task `test:stories`), `.gitignore` (`storybook-static`), `biome.json` (ignore `storybook-static`), `.github/workflows/ci.yml` (a `pnpm test:stories` step)
- **Depends on:** BW-02-02
- **Acceptance:** Dependencies: `storybook`, `@storybook/react-vite`, `@storybook/addon-vitest`, `@storybook/addon-a11y` (ADR-008), `@vitest/browser`, `@vitest/browser-playwright` and `playwright` (ADR-023), pinned per 12-agent-rules; `pnpm workshop` opens with its own `apps/workshop/src/Welcome.stories.tsx`; `pnpm test:stories` runs stories as tests in Chromium; a story with a planted a11y violation fails (then revert); baselines are written to `apps/workshop/__vis__/`. Plus the Definition of Done.
- **Out of scope:** Chromatic; component stories (each component ticket writes its own)
- **Estimate:** M

### BW-02-06 · Component scaffolder and packages/ui skeleton

- **Goal:** `pnpm new:component <layer> <Name>` creates the six convention files from templates and adds the export line to the layer barrel. This ticket also creates `packages/ui` itself, empty.
- **Files touched:** `tools/scaffold/**`, `package.json` (script `new:component`), `packages/ui/{package.json,tsconfig.json,vitest.config.ts}`, `packages/ui/src/index.ts`, `packages/ui/src/{atoms,molecules,organisms}/index.ts`
- **Depends on:** BW-02-02, BW-02-05
- **Acceptance:** Dependencies in `packages/ui`: `react` and `react-dom` as peers (ADR-001), `@storybook/react-vite` types for stories (ADR-008), Vitest, jsdom and Testing Library (ADR-023); running it for `atoms Demo` creates the six files and the barrel line, and lint, typecheck, the Demo unit test and `pnpm test:stories` (the Demo story renders in the workshop) all pass; `--dry-run` prints paths; the Demo files are deleted before the commit, so only the scaffolder and the empty ui package land. Plus the Definition of Done.
- **Out of scope:** Generating real components
- **Estimate:** S

### BW-02-07 · dockview skin and packages/themes skeleton

- **Goal:** Every dockview colour, size and border from tokens. This ticket also creates `packages/themes` itself.
- **Files touched:** `packages/themes/{package.json,tsconfig.json}`, `packages/themes/src/index.ts`, `packages/themes/src/skins/dockview.css`, `packages/themes/test/dockview-skin.test.ts`
- **Depends on:** BW-02-02, BW-02-03
- **Acceptance:** Dependency: `dockview-core` as a devDependency of themes, at the version shell's `dockview-react` uses, for the variable list (ADR-003); stylelint clean; `packages/themes/test/dockview-skin.test.ts` fails if any `--dv-*` variable in dockview's stylesheet is unmapped; theme coverage passes with the Workspace open (once BW-03-06 lands). Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-02-08 · Chrome and Workspace host

- **Goal:** TitleBar, ActivityBar and StatusBar as fixed chrome, and between them one dockview instance (the Workspace) holding the default arrangement: left edge group, centre group, right edge group, each with placeholder views. A placeholder view shows its id and a counter button, so state tests have something to keep. This ticket also creates `packages/shell` itself.
- **Files touched:** `packages/shell/{package.json,tsconfig.json}`, `packages/shell/src/index.ts`, `packages/shell/src/Frame.tsx`, `packages/shell/src/Frame.module.css`, `packages/shell/src/chrome/{TitleBar,ActivityBar,StatusBar,Workspace}/{index.tsx,*.module.css}`, `packages/shell/src/layout/{default-arrangement.ts,PlaceholderView.tsx,PlaceholderView.module.css}`, `apps/web/package.json`, `apps/web/src/{App.tsx,App.test.tsx,main.tsx}`, `apps/web/e2e/{workspace,smoke}.spec.ts`
- **Depends on:** Surface (BW-02-C01), Text (BW-02-C02), ScrollArea (BW-02-C05), BW-02-07, BW-02-03
- **Acceptance:** Dependencies: `dockview-react` in shell (ADR-003), workspace links to `@burn/ui`, `@burn/tokens`, `@burn/themes`; `apps/web/src/main.tsx` imports `tokens.css`, `fonts.css` and the dockview skin; matches the default-arrangement wireframe in 08-guardrails; chrome sizes from tokens; `apps/web/e2e/workspace.spec.ts` drags a placeholder tab into another group; dockview imported only in `chrome/Workspace` (lint). Plus the Definition of Done.
- **Out of scope:** Layout persistence, popout, floating, commands (M7); real view content
- **Estimate:** M

### BW-02-09 · Edge-group toggles

- **Goal:** Ctrl+B and Ctrl+Alt+B show and hide the left and right edge groups via `api.setVisible`; the hidden group keeps its views and their state.
- **Files touched:** `packages/shell/src/layout/edge-toggles.ts`, `packages/shell/src/chrome/Workspace/*`, `apps/web/e2e/edge-toggles.spec.ts`
- **Depends on:** BW-02-08
- **Acceptance:** `apps/web/e2e/edge-toggles.spec.ts`: toggling hides and restores the group at its previous size; a placeholder view's counter survives hide/show; CLS 0 during the toggle. Plus the Definition of Done.
- **Out of scope:** General keybinding service (M7); persistence (M7)
- **Estimate:** S

### BW-02-10 · Mobile arrangement

- **Goal:** Under `bp-mobile` (768px) the Workspace switches to a single group with every visible view as a tab, `data-layout="mobile"` goes on the Frame, the ActivityBar moves to the bottom as in the mobile wireframe, and the StatusBar steps aside as in the replay's compact layout (the replay keeps its rail on the left and opens panes over the map, which the fence rules out). The desktop arrangement is saved and reloaded with dockview's `reuseExistingPanels`, so no view remounts. Until ActivityBarItem (BW-07-C13) gives the bottom bar its items, the group's own tab strip switches tabs. No sheets or drawers.
- **Files touched:** `packages/shell/src/layout/mobile.ts`, `packages/shell/src/Frame.tsx`, `packages/shell/src/Frame.module.css`, `packages/shell/src/chrome/{ActivityBar,StatusBar,Workspace}/*`, `apps/web/e2e/mobile.spec.ts`
- **Depends on:** BW-02-08
- **Acceptance:** `apps/web/e2e/mobile.spec.ts` at 390px matches the mobile wireframe; widening back to 1440px restores the previous arrangement; a placeholder counter survives. Plus the Definition of Done.
- **Out of scope:** Touch gestures beyond tap
- **Estimate:** S

### BW-02-11 · Frame screenshot tests

- **Goal:** Lock the frame at 1440 and 390 with the M2 defaults (Burn Dark, after the replay chrome port). Light baselines are added by BW-03-04.
- **Files touched:** `apps/web/e2e/frame.spec.ts`, `apps/web/e2e/frame.spec.ts-snapshots/**`
- **Depends on:** BW-02-09, BW-02-10, BW-02-14
- **Acceptance:** Baselines committed under `apps/web/e2e/frame.spec.ts-snapshots/`; a 1px padding change fails the test. Plus the Definition of Done.
- **Out of scope:** Component-level snapshots (workshop does those); light theme
- **Estimate:** XS

### BW-02-12 · Ticket scope check

- **Goal:** CI step that checks every commit in a PR against its own ticket: the commit subject names one ticket ID, and the commit may touch only that ticket's Files touched list plus the standing exceptions. One PR can carry a whole milestone while each change stays inside its ticket (12-agent-rules).
- **Files touched:** `tools/ticket-scope/**`, `.github/workflows/ci.yml`, `package.json` (the `scope` script only)
- **Depends on:** BW-02-03
- **Acceptance:** Tests in `tools/ticket-scope/` show: a commit touching an unlisted file fails, naming the commit, the ticket and the file; a commit with no ticket ID fails; intake notes, ADRs, generated snapshots, and the lockfile in a ticket that lists a `package.json` always pass; a commit that touches only the handbook (the docs, the agent rules and the contributing guide) passes; the check passes on the M2 branch itself. Plus the Definition of Done.
- **Out of scope:** Judging code quality; checking PR titles
- **Estimate:** S

### BW-02-13 · Token reconciliation with the replay

- **Goal:** Settle the replay's values against `@burn/tokens` once, before any port (ADR-027). 04 gains a Burn Dark column, and Burn Dark becomes the `:root` default. Its surfaces, lines, text, icons and focus come from the Burn appearance layer (`burn-replay-study/candidate.css`, the `data-burn-review=burn` block): chrome `#0a0a0a` on surface-0 (title bar, activity bar, status bar), working panes `#121111` on surface-1, the recessed centre `#0d0d0d` on surface-2, raised `#1c1a18` on surface-3 and hover, the sunken pressed fill `#050505`, a current-row fill `#2b2927` that meets the 1.3:1 selection rule (Storm chose it over the replay's sunken fill), line `#262424`, text `#cccccc`, muted `#909090` (the layer's `#8c8c8c` lifted so muted text keeps 4.5:1 on that fill), icon `#7f7f7f`, focus and accent `#de9d69`. Ember is `#ff751a` (rugburn-client `app/tokens-tier1.css` `--ember-9` at `33d4a49`) in both darks, with `--map-edge-active` and `--viz-seq-9`; light keeps `#d9501a`. The evidence colours come from `app/casefiles/kylie-2026-001/case-surface.css` (`--state-observed`, `--state-derived`, `--state-hypothesis`). A token the replay does not set keeps its earlier dark value. Fonts follow `app/layout.tsx`: Geist for the interface, Geist Mono for IDs and figures, Plus Jakarta Sans for the case question (a new `--font-editorial`); IBM Plex Mono leaves. `--titlebar-height` becomes 44px.
- **Files touched:** `packages/tokens/{src,test,fonts}/**`, `NOTICE.md`, `docs/04-design-tokens.md`, `apps/workshop/.storybook/preview.tsx` (theme name only), `apps/web/e2e/workspace.spec.ts` (the title-bar height only)
- **Depends on:** BW-02-02, BW-02-04
- **Acceptance:** The intake note `docs/intake/replay-tokens.md` maps every changed token to its replay variable, file and commit, and lists the tokens that kept their earlier value; `docs/intake/fonts.md` records the Geist packages; the token test passes against the updated 04 tables; every contrast rule in 04 passes for all three columns; workshop baselines are regenerated and checked side by side with the replay. Plus the Definition of Done.
- **Out of scope:** Tokens the replay does not have; the Rugburn columns (BW-03-02); theme files (M3); component ports
- **Estimate:** S

### BW-02-14 · Port the replay chrome

- **Goal:** TitleBar, ActivityBar and StatusBar take the look and copy of the replay workstation (rugburn-client `app/casefiles/kylie-2026-001/case/case-workstation.{tsx,css}` at `33d4a49`, selectors `.ws-title`, `.ws-rail` and `.ws-status`) as the Burn appearance layer (`burn-replay-study/candidate.css`) refines it: a 44px title bar on the chrome surface with the case id in Geist Mono and the case question in the editorial face, the rail's chrome surface and edge, and the status bar on the chrome surface as the replay's mono status line. Until a case opens (M4) the title shows the product name in the question slot. The replay's 64px bottom dock is the timeline view (M6), not chrome.
- **Files touched:** `packages/shell/src/chrome/{TitleBar,ActivityBar,StatusBar}/**`, `packages/shell/src/Frame.module.css`, `apps/web/e2e/workspace.spec.ts`
- **Depends on:** BW-02-08, BW-02-13
- **Acceptance:** A capture of the frame at 1440 next to the replay workstation shows the same title-bar height, type, colours and edges; chrome sizes still come from tokens; the intake note `docs/intake/replay-chrome.md` lists each ported rule with its replay selector. Plus the Definition of Done.
- **Out of scope:** Rail items (ActivityBarItem, ported with its ticket); case header content (M4); the timeline dock (M6)
- **Estimate:** S

## Component tickets

### BW-02-C01 · Surface (atom)

- **Goal:** A box at one of four elevation levels (`--surface-0` to `--surface-3`; level 3 also gets `--shadow-popover`). It's the only way to set a background and border.
- **Files touched:** `packages/ui/src/atoms/Surface/{Surface.tsx,Surface.module.css,Surface.test.tsx,Surface.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in the default theme (BW-03-06 re-baselines it in all three built-in themes) at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** XS

### BW-02-C02 · Text (atom)

- **Goal:** Text on the type scale, with no free font sizes.
- **Files touched:** `packages/ui/src/atoms/Text/{Text.tsx,Text.module.css,Text.test.tsx,Text.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, disabled plus `AllStates`; visual snapshot passes in the default theme (BW-03-06 re-baselines it in all three built-in themes) at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-02-C03 · Mono (atom)

- **Goal:** Monospace text with tabular digits, for code-like values.
- **Files touched:** `packages/ui/src/atoms/Mono/{Mono.tsx,Mono.module.css,Mono.test.tsx,Mono.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, disabled plus `AllStates`; visual snapshot passes in the default theme (BW-03-06 re-baselines it in all three built-in themes) at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-02-C04 · Separator (atom)

- **Goal:** A `--border-width` rule in `--border` between groups of items.
- **Files touched:** `packages/ui/src/atoms/Separator/{Separator.tsx,Separator.module.css,Separator.test.tsx,Separator.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in the default theme (BW-03-06 re-baselines it in all three built-in themes) at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** XS

### BW-02-C05 · ScrollArea (atom)

- **Goal:** A scroll container with `--scrollbar-size` scrollbars in `--scrollbar-thumb` / `--scrollbar-thumb-hover` on a transparent track, shown while the pointer is over it (Radix ScrollArea).
- **Files touched:** `packages/ui/src/atoms/ScrollArea/{ScrollArea.tsx,ScrollArea.module.css,ScrollArea.test.tsx,ScrollArea.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover plus `AllStates`; visual snapshot passes in the default theme (BW-03-06 re-baselines it in all three built-in themes) at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-02-C06 · VisuallyHidden (atom)

- **Goal:** Content for screen readers only.
- **Files touched:** `packages/ui/src/atoms/VisuallyHidden/{VisuallyHidden.tsx,VisuallyHidden.module.css,VisuallyHidden.test.tsx,VisuallyHidden.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in the default theme (BW-03-06 re-baselines it in all three built-in themes) at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** XS
