# M18 · VS Code theme importer

Map VS Code colour themes onto our tokens, bundle four more themes, and port Catppuccin Mocha and Latte.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-18-01 · Catppuccin Mocha and Latte

- **Goal:** Port the Catppuccin palette (MIT) onto our tokens.
- **Files touched:** `packages/themes/src/themes/catppuccin-{mocha,latte}.json`, `NOTICE.md`
- **Depends on:** BW-03-01
- **Acceptance:** Pass contrast test; NOTICE credits Catppuccin. Plus the Definition of Done.
- **Out of scope:** Frappé, Macchiato
- **Estimate:** S

### BW-18-02 · VS Code theme mapper

- **Goal:** Map VS Code `colors` and `tokenColors` onto our tokens with fallbacks.
- **Files touched:** `packages/themes/src/importer/vscode.ts`
- **Depends on:** M3
- **Acceptance:** Importing four bundled themes passes the contrast test or reports which pairs fail. Plus the Definition of Done.
- **Out of scope:** Icon themes
- **Estimate:** M

### BW-18-03 · Bundle four themes

- **Goal:** Tokyo Night, GitHub Dark/Light, Dracula, Nord (all MIT), via the mapper.
- **Files touched:** `packages/themes/src/themes/imported/*`, `NOTICE.md`
- **Depends on:** BW-18-02
- **Acceptance:** Each passes coverage; NOTICE credits each. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-18-04 · Import-theme command

- **Goal:** Pick a VS Code theme JSON from disk and apply it.
- **Files touched:** `packages/shell/src/commands/import-theme.ts`
- **Depends on:** BW-18-02
- **Acceptance:** Bad JSON shows ErrorState with the reason. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S
