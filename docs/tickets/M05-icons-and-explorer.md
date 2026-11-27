# M05 · Icons and Explorer

Material file icons and the file-icon theme, the first interactive atoms and molecules (Kbd included), the views registry and the Explorer view.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-05-01 · Material file-icon subset build

- **Goal:** Script that reads material-icon-theme's manifest and copies the SVGs for our ~150 supported file types plus fallbacks.
- **Files touched:** `packages/icons/scripts/build-material-subset.ts`, `packages/icons/src/file-icons/{resolve.ts,manifest.json}`
- **Depends on:** BW-03-09
- **Acceptance:** Subset ≤ 300KB total; `resolve('foo.rs')` returns the Rust icon; unknown ext → generic file; NOTICE credits Material Icon Theme (MIT) and Material Design Icons (Apache-2.0). Plus the Definition of Done.
- **Out of scope:** Full 1,000+ icon set
- **Estimate:** S

### BW-05-02 · File-icon theme setting

- **Goal:** Setting `fileIconTheme: 'material'|'minimal'` with a palette-free toggle in settings state.
- **Files touched:** `packages/icons/src/file-icons/theme.ts`
- **Depends on:** BW-05-01
- **Acceptance:** Switching re-renders tree icons without reload. Plus the Definition of Done.
- **Out of scope:** Burn file icons
- **Estimate:** XS

### BW-05-03 · Views registry

- **Goal:** Views registry: `{id, title, icon, component, defaultPlacement, singleton, renderer, stateKey}` (see 02-architecture). The Explorer placeholder registers through it.
- **Files touched:** `packages/shell/src/registries/views.ts`
- **Depends on:** BW-02-08
- **Acceptance:** Registering a view is one entry; the ActivityBar lists registered views; type tests for the entry shape. Plus the Definition of Done.
- **Out of scope:** Placement changes, hiding and popout (M7)
- **Estimate:** M

### BW-05-04 · Tree keyboard parity tests

- **Goal:** Arrows, Home/End, Enter, Space, type-ahead, Shift-select, like VS Code.
- **Files touched:** `packages/ui/src/organisms/FileTree/FileTree.keyboard.test.tsx`
- **Depends on:** FileTree (BW-05-C17)
- **Acceptance:** All listed keys pass; focus never lost on collapse. Plus the Definition of Done.
- **Out of scope:** Rename and drag-and-drop
- **Estimate:** S

## Component tickets

### BW-05-C01 · FileIcon (atom)

- **Goal:** Renders the file or folder icon from the active file-icon theme.
- **Files touched:** `packages/ui/src/atoms/FileIcon/{FileIcon.tsx,FileIcon.module.css,FileIcon.test.tsx,FileIcon.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** BW-05-01, BW-05-02; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, disabled plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-05-C02 · Badge (atom)

- **Goal:** A small count or label.
- **Files touched:** `packages/ui/src/atoms/Badge/{Badge.tsx,Badge.module.css,Badge.test.tsx,Badge.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** XS

### BW-05-C03 · StatusDot (atom)

- **Goal:** A `--dot-size` (6px) state dot. No animation.
- **Files touched:** `packages/ui/src/atoms/StatusDot/{StatusDot.tsx,StatusDot.module.css,StatusDot.test.tsx,StatusDot.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** XS

### BW-05-C04 · Spinner (atom)

- **Goal:** A `--spinner-sm` or `--spinner-md` (12 or 16px) activity indicator. Reduced motion shows a static ring.
- **Files touched:** `packages/ui/src/atoms/Spinner/{Spinner.tsx,Spinner.module.css,Spinner.test.tsx,Spinner.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for loading plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** XS

### BW-05-C05 · Skeleton (atom)

- **Goal:** A placeholder block while loading.
- **Files touched:** `packages/ui/src/atoms/Skeleton/{Skeleton.tsx,Skeleton.module.css,Skeleton.test.tsx,Skeleton.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for loading plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** XS

### BW-05-C06 · Button (atom)

- **Goal:** A text button.
- **Files touched:** `packages/ui/src/atoms/Button/{Button.tsx,Button.module.css,Button.test.tsx,Button.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled, loading plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-05-C07 · IconButton (atom)

- **Goal:** A square icon-only button. `label` is required and drives the tooltip and aria-label.
- **Files touched:** `packages/ui/src/atoms/IconButton/{IconButton.tsx,IconButton.module.css,IconButton.test.tsx,IconButton.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled, loading plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-05-C08 · Kbd (atom)

- **Goal:** A keyboard shortcut chip that renders the right glyphs per OS.
- **Files touched:** `packages/ui/src/atoms/Kbd/{Kbd.tsx,Kbd.module.css,Kbd.test.tsx,Kbd.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** XS

### BW-05-C09 · TreeRow (molecule)

- **Goal:** One row of the tree: indent, twistie, FileIcon, label and trailing decorations.
- **Files touched:** `packages/ui/src/molecules/TreeRow/{TreeRow.tsx,TreeRow.module.css,TreeRow.test.tsx,TreeRow.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** FileIcon (BW-05-C01), Icon (BW-03-C03), Text (BW-02-C02), Badge (BW-05-C02), Spinner (BW-05-C04); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-05-C10 · ListRow (molecule)

- **Goal:** A generic row: icon, primary and secondary text, trailing meta.
- **Files touched:** `packages/ui/src/molecules/ListRow/{ListRow.tsx,ListRow.module.css,ListRow.test.tsx,ListRow.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-05-C11 · SectionHeader (molecule)

- **Goal:** A collapsible header for sidebar and inspector sections, with an action slot.
- **Files touched:** `packages/ui/src/molecules/SectionHeader/{SectionHeader.tsx,SectionHeader.module.css,SectionHeader.test.tsx,SectionHeader.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02), Badge (BW-05-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-05-C12 · EmptyState (molecule)

- **Goal:** Icon, one-line title, body and an optional action. Used by every pane.
- **Files touched:** `packages/ui/src/molecules/EmptyState/{EmptyState.tsx,EmptyState.module.css,EmptyState.test.tsx,EmptyState.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02), Button (BW-05-C06); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for empty plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-05-C13 · ErrorState (molecule)

- **Goal:** Icon, title, copyable error detail and a retry action.
- **Files touched:** `packages/ui/src/molecules/ErrorState/{ErrorState.tsx,ErrorState.module.css,ErrorState.test.tsx,ErrorState.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02), Button (BW-05-C06), Mono (BW-02-C03); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-05-C14 · LoadingState (molecule)

- **Goal:** Skeleton rows. Shows a label only after 300ms, to avoid flashing.
- **Files touched:** `packages/ui/src/molecules/LoadingState/{LoadingState.tsx,LoadingState.module.css,LoadingState.test.tsx,LoadingState.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Skeleton (BW-05-C05), Text (BW-02-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for loading plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-05-C15 · Menu (molecule)

- **Goal:** Radix dropdown and context menus. Exports Menu, ContextMenu, MenuItem, MenuCheckboxItem, MenuSeparator and MenuSub.
- **Files touched:** `packages/ui/src/molecules/Menu/{Menu.tsx,Menu.module.css,Menu.test.tsx,Menu.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02), Kbd (BW-05-C08), Separator (BW-02-C04); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, disabled plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-05-C16 · ActivityBarItem (molecule)

- **Goal:** One view in the ActivityBar: icon, badge, active marker, hidden dot; draggable onto the Workspace.
- **Files touched:** `packages/ui/src/molecules/ActivityBarItem/{ActivityBarItem.tsx,ActivityBarItem.module.css,ActivityBarItem.test.tsx,ActivityBarItem.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** IconButton (BW-05-C07), Badge (BW-05-C02), StatusDot (BW-05-C03); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-05-C17 · FileTree (organism)

- **Goal:** A virtualised tree (react-arborist) with keyboard parity with VS Code, a context menu and a type-ahead.
- **Files touched:** `packages/ui/src/organisms/FileTree/{FileTree.tsx,FileTree.module.css,FileTree.test.tsx,FileTree.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** TreeRow (BW-05-C09), Menu (BW-05-C15), EmptyState (BW-05-C12), ErrorState (BW-05-C13), LoadingState (BW-05-C14); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** L

### BW-05-C18 · Explorer (view)

- **Goal:** The case's files as a tree, from the active CaseSource.
- **Files touched:** `packages/shell/src/views/Explorer/{Explorer.tsx,Explorer.module.css,Explorer.test.tsx,Explorer.stories.tsx,index.ts,README.md}`, export line in `packages/shell/src/views/index.ts`, `packages/shell/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** FileTree (BW-05-C17), BW-05-03; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; Lists the fixture case; opening a file uses the openers registry; empty state offers 'Open folder' and 'Open sample case'. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S
