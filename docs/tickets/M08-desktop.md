# M08 · Desktop

Tauri 2 wrapper, native folder access, custom title bar, native popout windows, and `burn verify` from the app (ADR-012, ADR-025).

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

**Two parts ([ADR-040](../adr/ADR-040-the-path-to-m10.md)).** Part 1 ships before M10: BW-08-C01, BW-08-C02, BW-08-C03 and BW-08-C04. The desktop app itself (BW-08-01 to BW-08-05) is part 2 and ships after M10.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-08-01 · Tauri app scaffold

- **Goal:** `apps/desktop`: Burn in a window of its own (Tauri 2), showing the web build. The crate is a Cargo workspace of its own, with its own `deny.toml`, so the licences ADR-050 allows for Tauri stay out of the core. The page may ask nothing of the machine yet, and its content policy lets it load only what the app carries.
- **Files touched:** `apps/desktop/**`, `package.json` (`desktop:dev`, `desktop:build`), `pnpm-lock.yaml`, `deny.toml`, `biome.json` and `.gitignore` (what Tauri writes), `.github/workflows/ci.yml` (the crate is checked on Windows, its licences with the others)
- **Depends on:** M7
- **Acceptance:** `pnpm desktop:dev` opens the app on Windows; the built app draws the sample case with nothing refused by its content policy; `cargo deny` passes for both workspaces and fails on an MPL-2.0 crate ADR-050 does not name. Plus the Definition of Done.
- **Out of scope:** Signing
- **Estimate:** M

### BW-08-02 · Native folder source

- **Goal:** TauriFolderSource via the fs plugin with a scoped capability.
- **Files touched:** `apps/desktop/src/TauriFolderSource.ts`, `apps/desktop/src-tauri/capabilities/*.json`
- **Depends on:** BW-08-01
- **Acceptance:** Passes the CaseSource contract suite; capability allows only user-picked folders. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** M

### BW-08-03 · Custom title bar

- **Goal:** TitleBar region as the drag area; native window buttons on each OS.
- **Files touched:** `apps/desktop/src-tauri/tauri.conf.json`, `packages/shell/src/chrome/TitleBar/*`
- **Depends on:** BW-08-01
- **Acceptance:** Drag, double-click maximise and snap work on Windows. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-08-04 · Native popout windows

- **Goal:** Popouts open as Tauri `WebviewWindow`s instead of browser windows, sharing the same layout envelope.
- **Files touched:** `apps/desktop/src/popout.ts`
- **Depends on:** BW-08-01, BW-07-16
- **Acceptance:** Pop out, move to a second monitor, close: the group returns; layout JSON records the native window. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-08-05 · Verify from the desktop

- **Goal:** Open a local case in the desktop app and run `burn verify` through a Tauri command.
- **Files touched:** `apps/desktop/**`
- **Depends on:** BW-08-02, BW-05-08, ReceiptsSection (BW-08-C04)
- **Acceptance:** Each receipt in the Inspector shows match, mismatch or unavailable; verification runs off the UI thread; nothing touches the network until an RPC endpoint is configured. Plus the Definition of Done.
- **Out of scope:** Fetching new data from the app
- **Estimate:** M

## Component tickets

### BW-08-C01 · MiddleTruncate (atom)

- **Goal:** Middle ellipsis (`GeUn…a1F3`), with the full value kept for copy and the tooltip.
- **Files touched:** `packages/ui/src/atoms/MiddleTruncate/{MiddleTruncate.tsx,MiddleTruncate.module.css,MiddleTruncate.test.tsx,MiddleTruncate.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-08-C02 · Callout (molecule)

- **Goal:** An inline note box (info, warning, danger, missing-receipt) for Markdown and the inspector.
- **Files touched:** `packages/ui/src/molecules/Callout/{Callout.tsx,Callout.module.css,Callout.test.tsx,Callout.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-08-C03 · ReceiptChip (molecule)

- **Goal:** A source reference (OBS-014, a tx signature, a URL). The missing state is dashed and shown in the danger tone.
- **Files touched:** `packages/ui/src/molecules/ReceiptChip/{ReceiptChip.tsx,ReceiptChip.module.css,ReceiptChip.test.tsx,ReceiptChip.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table), `apps/workshop/.storybook/vitest.setup.ts` to wait for the tooltip a hover opens, so every machine captures it
- **Depends on:** Icon (BW-03-C03), Mono (BW-02-C03), MiddleTruncate (BW-08-C01), Tooltip (BW-03-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-08-C04 · ReceiptsSection (organism)

- **Goal:** Inspector section: receipts behind the selection, with missing receipts shown as gaps. None, nothing drawn.
- **Files touched:** `packages/ui/src/organisms/ReceiptsSection/{ReceiptsSection.tsx,ReceiptsSection.module.css,ReceiptsSection.test.tsx,ReceiptsSection.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** SectionHeader (BW-06-C06), ReceiptChip (BW-08-C03), Button (BW-07-C05), ErrorState (BW-07-C10), LoadingState (BW-07-C11); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, error, loading plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S
