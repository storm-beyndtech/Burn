# M08 · Viewers v1

Code, Markdown, JSON, CSV and image viewers, the domain display atoms, DataTable.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-08-01 · viewers package and Viewer interface

- **Goal:** `{canOpen, component, title, icon}` interface and registry wiring into openers.
- **Files touched:** `packages/viewers/src/{types,registry}.ts`
- **Depends on:** M7
- **Acceptance:** Registering a viewer needs one file + one registry line. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** XS

### BW-08-02 · CodeMirror skin

- **Goal:** EditorView theme and highlight style built from tokens.
- **Files touched:** `packages/themes/src/skins/codemirror.ts`
- **Depends on:** BW-08-01
- **Acceptance:** Theme coverage passes with CodeViewer open; live switch reconfigures without remount. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-08-03 · Shiki theme bridge

- **Goal:** Generate a TextMate theme from syntax tokens so Shiki and CM6 match.
- **Files touched:** `packages/themes/src/syntax/shiki-theme.ts`
- **Depends on:** BW-08-02
- **Acceptance:** Same keyword colour in CodeViewer and a Markdown code block (pixel test). Plus the Definition of Done.
- **Out of scope:** Bundling every grammar (lazy-load per language)
- **Estimate:** S

## Component tickets

### BW-08-C01 · MiddleTruncate (atom)

- **Goal:** Middle ellipsis (`GeUn…a1F3`), with the full value kept for copy and the tooltip.
- **Files touched:** `packages/ui/src/atoms/MiddleTruncate/{MiddleTruncate.tsx,MiddleTruncate.module.css,MiddleTruncate.test.tsx,MiddleTruncate.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-08-C02 · Address (atom)

- **Goal:** An on-chain address or signature: Mono plus MiddleTruncate. Display only.
- **Files touched:** `packages/ui/src/atoms/Address/{Address.tsx,Address.module.css,Address.test.tsx,Address.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, empty plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-08-C03 · Amount (atom)

- **Goal:** A number with its unit: fixed decimals per unit, tabular digits, sign tone. Takes bigint lamports.
- **Files touched:** `packages/ui/src/atoms/Amount/{Amount.tsx,Amount.module.css,Amount.test.tsx,Amount.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-08-C04 · Timestamp (atom)

- **Goal:** A time value in absolute, relative or clock form, with the zone label shown.
- **Files touched:** `packages/ui/src/atoms/Timestamp/{Timestamp.tsx,Timestamp.module.css,Timestamp.test.tsx,Timestamp.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-08-C05 · Link (atom)

- **Goal:** An internal or external link. External links get an icon and open in a new tab.
- **Files touched:** `packages/ui/src/atoms/Link/{Link.tsx,Link.module.css,Link.test.tsx,Link.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-08-C06 · PaneHeader (molecule)

- **Goal:** The header inside a dock pane: title and a toolbar slot.
- **Files touched:** `packages/ui/src/molecules/PaneHeader/{PaneHeader.tsx,PaneHeader.module.css,PaneHeader.test.tsx,PaneHeader.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Text (BW-02-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-08-C07 · Toolbar (molecule)

- **Goal:** A row of IconButtons in groups, with roving focus (arrow keys). Exports Toolbar and ToolbarGroup.
- **Files touched:** `packages/ui/src/molecules/Toolbar/{Toolbar.tsx,Toolbar.module.css,Toolbar.test.tsx,Toolbar.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** IconButton (BW-05-C07), Separator (BW-02-C04); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, focus plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-08-C08 · CopyableValue (molecule)

- **Goal:** A value plus a copy button with an inline "Copied" confirmation for `--feedback-duration` (1200ms).
- **Files touched:** `packages/ui/src/molecules/CopyableValue/{CopyableValue.tsx,CopyableValue.module.css,CopyableValue.test.tsx,CopyableValue.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** IconButton (BW-05-C07), Mono (BW-02-C03); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-08-C09 · Toast (molecule)

- **Goal:** A transient message (our skin over sonner). One line, with an optional action.
- **Files touched:** `packages/ui/src/molecules/Toast/{Toast.tsx,Toast.module.css,Toast.test.tsx,Toast.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02), Button (BW-05-C06); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-08-C10 · TableHeaderCell (molecule)

- **Goal:** A sortable column header with a sort icon and resize handle.
- **Files touched:** `packages/ui/src/molecules/TableHeaderCell/{TableHeaderCell.tsx,TableHeaderCell.module.css,TableHeaderCell.test.tsx,TableHeaderCell.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Text (BW-02-C02), Icon (BW-03-C03); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-08-C11 · Callout (molecule)

- **Goal:** An inline note box (info, warning, danger, missing-receipt) for Markdown and the inspector.
- **Files touched:** `packages/ui/src/molecules/Callout/{Callout.tsx,Callout.module.css,Callout.test.tsx,Callout.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-08-C12 · DataTable (organism)

- **Goal:** A virtualised table (TanStack Table + Virtual) with sort, column resize, sticky header and numeric alignment.
- **Files touched:** `packages/ui/src/organisms/DataTable/{DataTable.tsx,DataTable.module.css,DataTable.test.tsx,DataTable.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** TableHeaderCell (BW-08-C10), EmptyState (BW-05-C12), ErrorState (BW-05-C13), LoadingState (BW-05-C14); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** L

### BW-08-C13 · CodeViewer (viewer)

- **Goal:** CodeMirror 6 read-only (editable for notes later) with the token theme and folding.
- **Files touched:** `packages/viewers/src/CodeViewer/{CodeViewer.tsx,CodeViewer.module.css,CodeViewer.test.tsx,CodeViewer.stories.tsx,index.ts,README.md}`, export line in `packages/viewers/src/index.ts`, `packages/viewers/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** PaneHeader (BW-08-C06), Toolbar (BW-08-C07), LoadingState (BW-05-C14), ErrorState (BW-05-C13); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M

### BW-08-C14 · MarkdownViewer (viewer)

- **Goal:** unified/remark/rehype rendering with GFM, sanitising, Shiki code blocks, wikilinks and claim blocks with tier gutter marks (from M9). In M8 wikilinks render as plain Links; M9 swaps in EntityChip and claim marks.
- **Files touched:** `packages/viewers/src/MarkdownViewer/{MarkdownViewer.tsx,MarkdownViewer.module.css,MarkdownViewer.test.tsx,MarkdownViewer.stories.tsx,index.ts,README.md}`, export line in `packages/viewers/src/index.ts`, `packages/viewers/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Callout (BW-08-C11), Link (BW-08-C05); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M

### BW-08-C15 · JsonViewer (viewer)

- **Goal:** CodeMirror JSON mode with folding, plus a "copy path" action.
- **Files touched:** `packages/viewers/src/JsonViewer/{JsonViewer.tsx,JsonViewer.module.css,JsonViewer.test.tsx,JsonViewer.stories.tsx,index.ts,README.md}`, export line in `packages/viewers/src/index.ts`, `packages/viewers/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** CodeViewer parts (BW-08-C13), Toolbar (BW-08-C07); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-08-C16 · CsvViewer (viewer)

- **Goal:** A CSV or TSV file in a DataTable, with types detected (address, amount, time).
- **Files touched:** `packages/viewers/src/CsvViewer/{CsvViewer.tsx,CsvViewer.module.css,CsvViewer.test.tsx,CsvViewer.stories.tsx,index.ts,README.md}`, export line in `packages/viewers/src/index.ts`, `packages/viewers/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** DataTable (BW-08-C12), Address (BW-08-C02), Amount (BW-08-C03), Timestamp (BW-08-C04); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-08-C17 · ImageViewer (viewer)

- **Goal:** Image with fit/actual size, zoom and pan.
- **Files touched:** `packages/viewers/src/ImageViewer/{ImageViewer.tsx,ImageViewer.module.css,ImageViewer.test.tsx,ImageViewer.stories.tsx,index.ts,README.md}`, export line in `packages/viewers/src/index.ts`, `packages/viewers/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Toolbar (BW-08-C07); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S
