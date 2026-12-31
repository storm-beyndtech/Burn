# M08 · Desktop

Tauri 2 wrapper, native folder access, custom title bar, native popout windows, and `burn verify` from the app (ADR-012, ADR-025).

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

**Two parts ([ADR-040](../adr/ADR-040-the-path-to-m10.md)).** Part 1 ships before M10: BW-08-C01, BW-08-C02, BW-08-C03 and BW-08-C04. The desktop app itself (BW-08-01 to BW-08-13) is part 2 and ships after M10.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-08-01 · Tauri app scaffold

- **Goal:** `apps/desktop`: Burn in a window of its own (Tauri 2), showing the web build. The crate is a Cargo workspace of its own, with its own `deny.toml`, so the licences ADR-055 allows for Tauri stay out of the core. The page may ask nothing of the machine yet, and its content policy lets it load only what the app carries.
- **Files touched:** `apps/desktop/**`, `package.json` (`desktop:dev`, `desktop:build`), `pnpm-lock.yaml`, `deny.toml`, `biome.json` and `.gitignore` (what Tauri writes), `.github/workflows/ci.yml` (the crate is checked on Windows, its licences with the others)
- **Depends on:** M7
- **Acceptance:** `pnpm desktop:dev` opens the app on Windows; the built app draws the sample case with nothing refused by its content policy; `cargo deny` passes for both workspaces and fails on an MPL-2.0 crate ADR-055 does not name. Plus the Definition of Done.
- **Out of scope:** Signing
- **Estimate:** M

### BW-08-02 · Native folder source

- **Goal:** TauriFolderSource: the case folder of the desktop app, as a `CaseSource`. The Rust side holds the folder and answers four commands of its own (pick a case, the last case, list, read) in place of the fs plugin, so the page never names a folder or learns where it is. It says when a file changes.
- **Files touched:** `apps/desktop/src/TauriFolderSource.ts`, `apps/desktop/src/TauriFolderSource.test.ts`, `apps/desktop/src-tauri/{build.rs,Cargo.toml,Cargo.lock,capabilities/*.json}`, `apps/desktop/src-tauri/src/{main,folder}.rs`, `apps/desktop/{package.json,tsconfig.json}`, `pnpm-lock.yaml`, `biome.json`, `.gitignore` and `packages/config/stylelint.config.mjs` (what Tauri writes)
- **Depends on:** BW-08-01
- **Acceptance:** Passes the CaseSource contract suite; a path that climbs out, names a drive or goes through a link is refused, and so is every command the capability does not list; dot files and `node_modules` are not listed; the picker belongs to the window, so there is never a second one. Plus the Definition of Done.
- **Out of scope:** Writing to the folder (BW-11-02)
- **Estimate:** M

BW-08-03 as it stands now comes from Storm on 2026-12-29, on the first look at the app: two bars at the top were one too many, the logo stood there twice, and the icon was too small on the taskbar.

### BW-08-03 · Custom title bar

- **Goal:** One row over everything, on the desktop too: the case's name at the left with the way to open another, the search in the middle, the window's own buttons at the right. The window has no bar of its own over it, and the TitleBar is what it is dragged by. The app's icon is the mark alone, without a tile, and fills its space.
- **Files touched:** `packages/shell/src/chrome/TitleBar/*`, `packages/shell/src/Frame.tsx`, `packages/shell/src/index.ts`, `packages/shell/src/keybindings/defaults.json`, `packages/shell/test/{title-bar,palette-parity,layout-commands}.test.*`, `packages/icons/src/names.ts`, `packages/icons/src/sets/lucide.ts`, `apps/desktop/src-tauri/icons/*`
- **Depends on:** BW-08-01
- **Acceptance:** Minimise, maximise, restore and close work by mouse and keyboard, with a visible focus ring; a double click on the bar fills the screen; the window keeps the frame Windows snaps by; a window as narrow as a phone keeps its buttons; in the browser there are no window buttons, and nothing offers to open a folder; Ctrl+O opens one where it can be done. Plus the Definition of Done.
- **Out of scope:** The buttons of macOS and Linux (M14); a menu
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

BW-08-06 puts BW-08-02 and BW-08-03 together in the app.

### BW-08-06 · Opening a case folder

- **Goal:** Pick a folder and the workstation opens on it: the files, the map, the graph, the proof and the rest. The desktop app has an entry of its own over the web app, opens the last case again when it starts, and the sample before there is one.
- **Files touched:** `apps/web/src/{App,views}.tsx`, `apps/web/src/folder-case.ts`, `apps/web/src/folder-case.worker.ts`, `apps/web/src/folder-case.test.tsx`, `apps/web/src/index.ts`, `apps/web/package.json`, `apps/desktop/{index.html,vite.config.ts,README.md}`, `apps/desktop/src/main.tsx`, `apps/desktop/src-tauri/tauri.conf.json`, `apps/desktop/src-tauri/capabilities/*.json`, `.github/workflows/ci.yml`
- **Depends on:** BW-08-02, BW-08-03
- **Acceptance:** A picked folder opens in every view, and again at the next start; its index is built off the UI thread; a file added to the folder appears in the list by itself; a folder that is gone, or is no case, says so in the views and leaves the way to another; each folder keeps a layout of its own. Plus the Definition of Done.
- **Out of scope:** Rebuilding the map and the graph when a note changes; indexing a file of 30 MB or more (it is listed and opens); opening a folder in the browser (M16)
- **Estimate:** M

BW-08-07 comes from Storm on 2026-12-29: the front page should give people a glimpse of the workstation before they try it.

### BW-08-07 · The README, as a case study

- **Goal:** The front page of the repo walks through one made-up investigation with pictures and clips of the real app, says what works today and how to run it. The case it follows is in the repo, for anyone to open.
- **Files touched:** `README.md`, `.github/readme/**`, `examples/twelve-launches/**`
- **Depends on:** BW-08-06, ADR-045
- **Acceptance:** Every picture is of the app on the case in `examples/`, and nothing in it is real; the case says so in its first note; every command in the README runs; nothing is said to work that does not; links pass `pnpm docs:links`. Plus the Definition of Done.
- **Out of scope:** The landing page; the waitlist
- **Estimate:** M

### BW-08-08 · A case's flow file, opened with its folder

- **Goal:** A case folder that keeps its transfers in a flow file (`burn/*.json`, ADR-046) opens with them on the map and the graph, as the import would have written them. A flow file Burn cannot read says why in one line. The records of a fetched window stay out of the graph (ADR-053). A case with nothing dated shows no clock on its map.
- **Files touched:** `apps/web/src/{folder-case.ts,folder-case.worker.ts,folder-case.test.tsx}`, `packages/viz/src/views/OperationMap/{OperationMap.tsx,OperationMap.module.css,OperationMap.test.tsx,README.md}`
- **Depends on:** BW-08-06, BW-12-04, BW-05-15
- **Acceptance:** A folder with a flow file draws its wallets and transfers, and its made records open like any file; other JSON is left alone; a broken flow file gives one line, not a dump; a case with wallets and no dated transfer shows no play bar and no time. Plus the Definition of Done.
- **Out of scope:** Writing the records into the folder (BW-11-02); flow files of other chains than EVM
- **Estimate:** S

### BW-08-09 · Checks that don't slow each other down

- **Goal:** GitHub ran every package's tests at once on one small machine, and tests that measure speed failed there on code nobody had touched. The check job runs two packages at a time.
- **Files touched:** `.github/workflows/ci.yml`
- **Depends on:** BW-01-05
- **Acceptance:** Every test still runs, and no limit changes; the speed tests pass on a pull request that touches none of what they measure. Plus the Definition of Done.
- **Out of scope:** Changing a limit; the bench job
- **Estimate:** XS

### BW-08-10 · A fetch that tells each step

- **Goal:** `burn fetch` printed its lines as it went, so nothing else could show how far it was. It now tells each step to whoever calls it, and that caller can stop it there. What the command prints does not change, except that an endpoint it can't reach is said in plain words.
- **Files touched:** `crates/burn-cli/src/{lib,window,http}.rs`, `crates/burn-cli/tests/fetch.rs`
- **Depends on:** BW-05-07, ADR-058
- **Acceptance:** The steps, printed, are the command's own lines (test); a fetch that is stopped leaves whole receipts in the case (test); no error names a flag the app doesn't have. Plus the Definition of Done.
- **Out of scope:** Progress for a window of time
- **Estimate:** S

### BW-08-11 · The chain, from the desktop app

- **Goal:** The app's Rust side takes an RPC URL, checks which network it serves, and reads a wallet or a transaction into a new case or the open one with the code of `burn fetch`. The page is told the provider's name and never gets the URL back.
- **Files touched:** `apps/desktop/src-tauri/{build.rs,Cargo.toml,Cargo.lock,capabilities/*.json}`, `apps/desktop/src-tauri/src/{main,chain}.rs`
- **Depends on:** BW-08-02, BW-08-10
- **Acceptance:** No answer or error holds the URL (test); a name that is a path, is reserved by Windows or is taken is refused (tests); an endpoint of another chain is refused before anything is written; one read at a time; `cargo deny` passes. Plus the Definition of Done.
- **Out of scope:** Keeping the URL between runs; EVM chains; windows of time
- **Estimate:** M

### BW-08-12 · Read a wallet

- **Goal:** A tab that asks for an RPC URL, a wallet or a transaction and where it goes, shows how far the reading is, and opens the case. The button beside the title and Ctrl+N bring it.
- **Files touched:** `apps/desktop/src/{main.tsx,ReadWallet.tsx,ReadWallet.module.css,ReadWallet.test.tsx}`, `apps/desktop/{package.json,vite.config.ts,README.md}`, `pnpm-lock.yaml`, `apps/web/src/{App,views}.tsx`, `packages/shell/src/Frame.tsx`, `packages/shell/src/chrome/{TitleBar,Workspace}/index.tsx`, `packages/shell/src/keybindings/defaults.json`, `packages/shell/test/{title-bar,palette-parity,layout-commands}.test.*`
- **Depends on:** BW-08-06, BW-08-11
- **Acceptance:** A wallet pasted into the app opens as a case on its map; gaps are listed before it opens; the URL field is emptied once it is accepted; in the browser nothing offers to read a wallet; it works by keyboard alone. Plus the Definition of Done.
- **Out of scope:** Keeping the URL between runs; reading more of a wallet already in the case
- **Estimate:** M

### BW-08-13 · The RPC URL, remembered

- **Goal:** The app keeps the RPC URL in Windows' own password store, so it is pasted once. The screen says so, and has a button that forgets it.
- **Files touched:** `apps/desktop/src-tauri/{build.rs,Cargo.toml,Cargo.lock,capabilities/*.json}`, `apps/desktop/src-tauri/src/{main,chain,vault}.rs`, `apps/desktop/src/{main.tsx,ReadWallet.tsx,ReadWallet.test.tsx}`, `apps/desktop/README.md`
- **Depends on:** BW-08-12
- **Acceptance:** A URL taken in one run is there in the next, for this user on this computer only (test); Forget removes it from the store (test); a remembered one that now serves another network is refused before anything is read (test); a store that fails leaves the URL usable until the app closes, and the screen says that; no file holds it. Plus the Definition of Done.
- **Out of scope:** macOS and Linux stores; more than one URL
- **Estimate:** S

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
