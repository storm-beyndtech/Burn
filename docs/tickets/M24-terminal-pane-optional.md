# M24 · Terminal pane (optional)

xterm.js in a dock group, only if a real use shows up.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-24-01 · Terminal pane

- **Goal:** xterm.js in the bottom dock group with our skin; local shell only on desktop.
- **Files touched:** `packages/viewers/src/Terminal/*`
- **Depends on:** M22
- **Acceptance:** Opens via palette; theme follows tokens. Plus the Definition of Done.
- **Out of scope:** Remote shells
- **Estimate:** M
