# M13 · Work modes

Investigate, Review, Publish and Agent Ops as layout presets, with a mode-swap acceptance test.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-13-01 · Mode registry and presets

- **Goal:** Four preset layout envelopes (Investigate, Review, Publish, Agent Ops) plus their default views and Inspector focus.
- **Files touched:** `packages/shell/src/modes/*.json`, `packages/shell/src/registries/modes.ts`
- **Depends on:** M11
- **Acceptance:** Each preset matches its wireframe (screenshot). Plus the Definition of Done.
- **Out of scope:** New chrome or views
- **Estimate:** S

### BW-13-02 · Save and reset modes

- **Goal:** User-modified layout saved per mode; "Reset mode" restores the preset.
- **Files touched:** `packages/shell/src/state/modes.ts`
- **Depends on:** BW-13-01
- **Acceptance:** Switching keeps selection and open files. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-13-03 · Mode swap acceptance

- **Goal:** Extend the fluid suite: arrange a mode, swap to another, swap back; both layouts and all view states are exactly as left.
- **Files touched:** `apps/web/e2e/modes.spec.ts`
- **Depends on:** BW-13-02, BW-07-20
- **Acceptance:** Passes for all pairs of modes; serialised JSON compared. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** XS

## Component tickets

### BW-13-C01 · SegmentedControl (molecule)

- **Goal:** A small set of exclusive options (modes, view toggles), using Radix ToggleGroup.
- **Files touched:** `packages/ui/src/molecules/SegmentedControl/{SegmentedControl.tsx,SegmentedControl.module.css,SegmentedControl.test.tsx,SegmentedControl.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S
