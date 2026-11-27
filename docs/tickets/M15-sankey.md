# M15 · Sankey

Value flow with lamport-exact reconciliation.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-15-01 · Ledger reconciliation test

- **Goal:** Sankey totals equal ledger sums to the lamport (bigint).
- **Files touched:** `packages/viz/test/sankey-ledger.test.ts`
- **Depends on:** SankeyView (BW-15-C01)
- **Acceptance:** Off-by-one lamport fails. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** XS

## Component tickets

### BW-15-C01 · SankeyView (viz)

- **Goal:** Value flow from funders through hubs to exits, with totals reconciled to the lamport.
- **Files touched:** `packages/viz/src/views/SankeyView/{SankeyView.tsx,SankeyView.module.css,SankeyView.test.tsx,SankeyView.stories.tsx,index.ts,README.md}`, export line in `packages/viz/src/views/index.ts`, `packages/viz/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** VizTooltip (BW-11-C06), Legend (BW-11-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M
