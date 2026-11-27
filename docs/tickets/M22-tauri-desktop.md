# M22 · Tauri desktop

Tauri 2 wrapper, native folder access, custom title bar, native popout windows.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-22-01 · Tauri app scaffold

- **Goal:** apps/desktop with Tauri 2, loading the web build.
- **Files touched:** `apps/desktop/**`
- **Depends on:** M21
- **Acceptance:** `pnpm desktop:dev` opens the app on Windows. Plus the Definition of Done.
- **Out of scope:** Signing
- **Estimate:** M

### BW-22-02 · Native folder source

- **Goal:** TauriFolderSource via the fs plugin with a scoped capability.
- **Files touched:** `apps/desktop/src/TauriFolderSource.ts`, `apps/desktop/src-tauri/capabilities/*.json`
- **Depends on:** BW-22-01
- **Acceptance:** Passes the CaseSource contract suite; capability allows only user-picked folders. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** M

### BW-22-03 · Custom title bar

- **Goal:** TitleBar region as the drag area; native window buttons on each OS.
- **Files touched:** `apps/desktop/src-tauri/tauri.conf.json`, `packages/shell/src/chrome/TitleBar/*`
- **Depends on:** BW-22-01
- **Acceptance:** Drag, double-click maximise and snap work on Windows. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-22-04 · Native popout windows

- **Goal:** Popouts open as Tauri `WebviewWindow`s instead of browser windows, sharing the same layout envelope.
- **Files touched:** `apps/desktop/src/popout.ts`
- **Depends on:** BW-22-01, BW-07-09
- **Acceptance:** Pop out, move to a second monitor, close: the group returns; layout JSON records the native window. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S
