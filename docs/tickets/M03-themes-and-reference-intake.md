# M03 · Themes and reference intake

Theme schema, the three replay themes (Burn Dark, Rugburn Dark, Rugburn Light), live switching with no remount, contrast and coverage tests, the Icon atom and icon registry (Lucide) the status bar needs, and the replay reference: intake notes and reference captures for every component in scope (ADR-027).

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-03-01 · Theme schema and loader

- **Goal:** zod schema for a theme JSON; loader that writes CSS variables.
- **Files touched:** `packages/themes/src/{schema,load}.ts`, `packages/themes/src/index.ts` (exports only), `packages/themes/test/{schema,load}.test.ts`, `packages/themes/package.json` (zod only)
- **Depends on:** M2
- **Acceptance:** Invalid theme JSON fails with the missing token named; unit tests. Plus the Definition of Done.
- **Out of scope:** Importer (M18)
- **Estimate:** S

### BW-03-02 · Rugburn Dark and Rugburn Light

- **Goal:** Rugburn Dark and Rugburn Light as the replay draws them (ADR-027). First reconcile the Rugburn Dark and Rugburn Light columns of 04-design-tokens with the replay: the cool dark (`#0e0f12` recess, `#15171b` panes) and the neutral light (`#e9e9e7` recess, `#f8f8f6` panes) from the Burn appearance layer (`burn-replay-study/candidate.css`, `data-burn-theme` rugburn and light) and rugburn-client `app/tokens-tier1.css` and `app/tokens-tier2.css` at `33d4a49`. The handbook's earlier warm values are withdrawn. Then write the two theme files with exactly the reconciled values.
- **Files touched:** `packages/themes/src/themes/rugburn-{dark,light}.json`, `docs/04-design-tokens.md`
- **Depends on:** BW-03-01
- **Acceptance:** The intake note `docs/intake/replay-themes.md` maps every changed value to its replay variable and file; pass contrast test; ember used only for active trace and navigation tokens. Plus the Definition of Done.
- **Out of scope:** Other themes
- **Estimate:** S

### BW-03-03 · Burn Dark

- **Goal:** The Burn Dark theme file, the default theme (ADR-027), with exactly the Burn Dark column of 04-design-tokens that BW-02-13 settled.
- **Files touched:** `packages/themes/src/themes/burn-dark.json`
- **Depends on:** BW-03-01, BW-02-13
- **Acceptance:** Pass contrast test; every value traces to the replay reference captures; ember used only for active trace and navigation tokens. Plus the Definition of Done.
- **Out of scope:** Changing the replay's look
- **Estimate:** S

### BW-03-04 · ThemeProvider and live switch

- **Goal:** Switch themes with no remount, persist choice, follow OS preference by default, and set `data-polarity` so the light shadows apply.
- **Files touched:** `packages/themes/src/provider/{ThemeProvider.tsx,useTheme.ts}`, `packages/themes/src/{index,builtins}.ts`, `packages/themes/test/provider.test.tsx`, `packages/themes/{package.json,tsconfig.json}` (React, and the test libraries the workspace already has), `apps/web/src/main.tsx` (mount the provider), `apps/workshop/.storybook/{preview.tsx,vitest.setup.ts}` and `apps/workshop/package.json` (the toolbar lists the built-in themes, and every snapshot story is captured in each of them), `apps/web/e2e/frame.spec.ts`, `apps/web/e2e/frame.spec.ts-snapshots/**`
- **Depends on:** BW-03-01, BW-03-02
- **Acceptance:** Switch completes in < 100ms (measured); React DevTools shows no remount of the Frame; choice persists; `apps/web/e2e/frame.spec.ts` gains Rugburn Light baselines at 1440 and 390; workshop baselines exist for every snapshot story in each built-in theme. Plus the Definition of Done.
- **Out of scope:** Skins for third-party libs (each lib's milestone)
- **Estimate:** S

### BW-03-05 · Contrast test

- **Goal:** Check every text/background pair and focus ring in every theme.
- **Files touched:** `packages/themes/test/contrast.test.ts`
- **Depends on:** BW-03-02, BW-03-03
- **Acceptance:** WCAG AA 4.5:1 text, 3:1 large text and focus ring; fails name the pair. Plus the Definition of Done.
- **Out of scope:** Visual review
- **Estimate:** XS

### BW-03-06 · Theme coverage test

- **Goal:** Playwright renders the workshop's AllStates stories per theme and fails on any computed colour not in that theme.
- **Files touched:** `apps/workshop/test/theme-coverage.spec.ts`, `apps/workshop/vitest.config.ts` (a second browser project, so `test:stories` runs the spec beside the stories), and the two stories it first catches painting browser-default colours: `packages/ui/src/atoms/VisuallyHidden/VisuallyHidden.stories.tsx` (a bare button) and `packages/ui/src/atoms/Tooltip/Tooltip.stories.tsx` (the browser focus ring on its stand-in trigger)
- **Depends on:** BW-03-04, BW-02-05
- **Acceptance:** Planting a hex colour in a story fails the test. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-03-07 · Theme picker command and status bar item

- **Goal:** Status bar shows the theme; clicking opens a picker of ThemeOptions.
- **Files touched:** `packages/shell/src/chrome/StatusBar/*`, `packages/shell/src/theme-picker/*`, `apps/web/e2e/theme-picker.spec.ts` (the keyboard checks; shell has no unit-test setup), `apps/web/src/App.test.tsx` (the status bar now reads the theme, so the test renders under the ThemeProvider as `main.tsx` does)
- **Depends on:** StatusBarItem (BW-03-C04), ThemeOption (BW-03-C05)
- **Acceptance:** Keyboard-only switching works; picker previews on arrow, commits on Enter, reverts on Esc. Plus the Definition of Done.
- **Out of scope:** Palette integration (M7)
- **Estimate:** S

### BW-03-08 · Icon registry and names

- **Goal:** `IconName` union, registry map, `<Icon>` resolves through it; Lucide set wrapper with fixed props.
- **Files touched:** `packages/icons/**` (the package: `packages/icons/package.json`, its `src/{names,glyph,registry,index}.ts`, `src/sets/lucide.ts` and tests), `packages/config/depcruise.cjs` and `tools/lint-fixtures/cases.json` (the Lucide fence only), `NOTICE.md` (the Lucide and Feather credit, 06-icons)
- **Depends on:** M2
- **Acceptance:** Unknown name is a type error; every `IconName` has a glyph (test); Lucide imported only here (lint). Plus the Definition of Done.
- **Out of scope:** Burn Icons (M20)
- **Estimate:** S

### BW-03-09 · Replay reference intake

- **Goal:** Intake notes for every replay source the port tickets will use: rugburn-client at `33d4a49` plus the Burn appearance layer, Storm's own code, Apache-2.0 on entry (ADR-024). A table maps each replay component to its 05-components row.
- **Files touched:** `docs/intake/replay-reference.md`
- **Depends on:** M2
- **Acceptance:** Every inventory row with a replay counterpart lists its source path and commit; the replay's development adapter hooks are listed as excluded; nothing is copied into the repo by this ticket. Plus the Definition of Done.
- **Out of scope:** Copying code; components with no replay counterpart
- **Estimate:** S

### BW-03-10 · Reference captures

- **Goal:** A script that captures each mapped replay component at 1440 and 430 px in Burn Dark, Rugburn Dark and Rugburn Light from the pinned replay. These images are the parity references for every port ticket.
- **Files touched:** `tools/reference-captures/**`, `apps/workshop/__reference__/**`
- **Depends on:** BW-03-09, BW-02-05
- **Acceptance:** Re-running the script on the same replay commit reproduces every image within the visual-test threshold; each image is named by inventory row, theme and width; captures show only the approved public KYLIE subset. Plus the Definition of Done.
- **Out of scope:** Porting components; Storybook stories
- **Estimate:** M

## Component tickets

### BW-03-C01 · Swatch (atom)

- **Goal:** A colour sample for the theme picker and legends.
- **Files touched:** `packages/ui/src/atoms/Swatch/{Swatch.tsx,Swatch.module.css,Swatch.test.tsx,Swatch.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** XS

### BW-03-C02 · Tooltip (atom)

- **Goal:** A Radix tooltip: `--tooltip-delay` (500ms) first delay, then instant for `--tooltip-skip` (800ms) while moving between triggers.
- **Files touched:** `packages/ui/src/atoms/Tooltip/{Tooltip.tsx,Tooltip.module.css,Tooltip.test.tsx,Tooltip.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, focus plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-03-C03 · Icon (atom)

- **Goal:** Renders a UI icon by name from the icon registry. This is the only way to draw a UI icon.
- **Files touched:** `packages/ui/src/atoms/Icon/{Icon.tsx,Icon.module.css,Icon.test.tsx,Icon.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** BW-03-08; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, disabled plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-03-C04 · StatusBarItem (molecule)

- **Goal:** Icon plus text in the status bar, optionally clickable, with a tooltip.
- **Files touched:** `packages/ui/src/molecules/StatusBarItem/{StatusBarItem.tsx,StatusBarItem.module.css,StatusBarItem.test.tsx,StatusBarItem.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02), Tooltip (BW-03-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-03-C05 · ThemeOption (molecule)

- **Goal:** A row in the theme picker: swatch strip, name and polarity.
- **Files touched:** `packages/ui/src/molecules/ThemeOption/{ThemeOption.tsx,ThemeOption.module.css,ThemeOption.test.tsx,ThemeOption.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table), `apps/workshop/.storybook/preview.tsx` to give each built-in theme's colours to `[data-theme-scope=<id>]`, since `ui` can't import `themes` (03-folder-structure)
- **Depends on:** Swatch (BW-03-C01), Text (BW-02-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S
