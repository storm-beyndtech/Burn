# M16 · FolderSource

Open a local case folder in the browser with the File System Access API, built on the M4 folder adapter in `packages/sources`.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-16-01 · FolderSource

- **Goal:** CaseSource over the File System Access API with polling watch, built on the M4 folder adapter, including write and rename.
- **Files touched:** `packages/sources/src/FolderSource.ts`
- **Depends on:** M4, BW-04-09, BW-11-02
- **Acceptance:** Passes the CaseSource contract suite including write and rename; permission re-request on reload. Plus the Definition of Done.
- **Out of scope:** Firefox/Safari write support
- **Estimate:** M

### BW-16-02 · Open-folder flow

- **Goal:** Palette command and empty-state action; permission Dialog.
- **Files touched:** `packages/shell/src/commands/open-folder.ts`
- **Depends on:** BW-16-01, Dialog (BW-11-C01)
- **Acceptance:** Works in Chromium; clear message in unsupported browsers. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

## Component tickets

### BW-16-C01 · Checkbox (atom)

- **Goal:** A Radix checkbox.
- **Files touched:** `packages/ui/src/atoms/Checkbox/{Checkbox.tsx,Checkbox.module.css,Checkbox.test.tsx,Checkbox.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-16-C02 · Switch (atom)

- **Goal:** A Radix switch for settings.
- **Files touched:** `packages/ui/src/atoms/Switch/{Switch.tsx,Switch.module.css,Switch.test.tsx,Switch.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-16-C03 · Field (molecule)

- **Goal:** Label, control, help text and error message for settings and dialogs.
- **Files touched:** `packages/ui/src/molecules/Field/{Field.tsx,Field.module.css,Field.test.tsx,Field.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Text (BW-02-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, error, disabled plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S
