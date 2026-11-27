# M06 · Commands and palette

Command registry, keybindings, context keys, Ctrl/Cmd-K and Ctrl/Cmd-P, the Search view.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-06-01 · Command registry

- **Goal:** `{id, title, category, icon?, when?, run}`; menus, palette and keybindings read it.
- **Files touched:** `packages/shell/src/registries/commands.ts`
- **Depends on:** M5
- **Acceptance:** Duplicate id throws in dev; unit tests. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-06-02 · Keybinding service

- **Goal:** `keybindings.json` defaults, OS-aware modifiers, conflict test.
- **Files touched:** `packages/shell/src/keybindings/*`
- **Depends on:** BW-06-01
- **Acceptance:** Conflict test fails on duplicates; Ctrl+B etc. move here from M2. Plus the Definition of Done.
- **Out of scope:** User keybinding editor
- **Estimate:** S

### BW-06-03 · Context keys

- **Goal:** Minimal `when` clause support (focusedRegion, activeViewer, hasSelection).
- **Files touched:** `packages/shell/src/context-keys.ts`
- **Depends on:** BW-06-01
- **Acceptance:** Commands hide or disable correctly in tests. Plus the Definition of Done.
- **Out of scope:** Full VS Code when-grammar
- **Estimate:** S

### BW-06-04 · File quick-open

- **Goal:** Ctrl/Cmd-P fuzzy file search over the case (fuzzysort).
- **Files touched:** `packages/shell/src/palette/files.ts`
- **Depends on:** CommandPalette (BW-06-C05)
- **Acceptance:** 10k-file fixture returns results in < 50ms. Plus the Definition of Done.
- **Out of scope:** Full-text search
- **Estimate:** S

### BW-06-05 · Palette parity test

- **Goal:** Every command reachable from a menu or button is also in the palette.
- **Files touched:** `packages/shell/test/palette-parity.test.ts`
- **Depends on:** BW-06-01
- **Acceptance:** Test lists offenders by id. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** XS

## Component tickets

### BW-06-C01 · TextInput (atom)

- **Goal:** A single-line input.
- **Files touched:** `packages/ui/src/atoms/TextInput/{TextInput.tsx,TextInput.module.css,TextInput.test.tsx,TextInput.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, disabled, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C02 · SearchField (molecule)

- **Goal:** TextInput plus a search icon, clear button and a Kbd hint.
- **Files touched:** `packages/ui/src/molecules/SearchField/{SearchField.tsx,SearchField.module.css,SearchField.test.tsx,SearchField.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** TextInput (BW-06-C01), Icon (BW-03-C03), IconButton (BW-05-C07), Kbd (BW-05-C08), Spinner (BW-05-C04); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C03 · CommandItem (molecule)

- **Goal:** A cmdk row: icon, title, category and keybinding.
- **Files touched:** `packages/ui/src/molecules/CommandItem/{CommandItem.tsx,CommandItem.module.css,CommandItem.test.tsx,CommandItem.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02), Kbd (BW-05-C08); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, active, disabled plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C04 · Popover (molecule)

- **Goal:** A Radix popover with our surface level 3.
- **Files touched:** `packages/ui/src/molecules/Popover/{Popover.tsx,Popover.module.css,Popover.test.tsx,Popover.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Surface (BW-02-C01); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, focus plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C05 · CommandPalette (organism)

- **Goal:** Ctrl/Cmd-K for commands and Ctrl/Cmd-P for files (cmdk), with recent items first.
- **Files touched:** `packages/ui/src/organisms/CommandPalette/{CommandPalette.tsx,CommandPalette.module.css,CommandPalette.test.tsx,CommandPalette.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** SearchField (BW-06-C02), CommandItem (BW-06-C03), EmptyState (BW-05-C12); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M

### BW-06-C06 · Search (view)

- **Goal:** Filename and content search over the open case, results grouped by file.
- **Files touched:** `packages/shell/src/views/Search/{Search.tsx,Search.module.css,Search.test.tsx,Search.stories.tsx,index.ts,README.md}`, export line in `packages/shell/src/views/index.ts`, `packages/shell/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** SearchField (BW-06-C02), ListRow (BW-05-C10), BW-06-04; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; Results in < 100ms on the fixture; Enter opens at the match. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S
