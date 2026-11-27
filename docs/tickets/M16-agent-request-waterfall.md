# M16 · Agent-request waterfall

Agent and API call timing, cost and result per call, from agent-runs.jsonl, plus the Runs view.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-16-01 · agent-runs.jsonl schema

- **Goal:** AgentRun schema: id, tool, start, end, cost {credits, usd}, result, producedIds.
- **Files touched:** `packages/case-model/src/schema/agent-run.ts`
- **Depends on:** M4
- **Acceptance:** Fixture generator emits a realistic runs file; tests. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-16-02 · Cost rollup

- **Goal:** Totals by tool, by result and by hour.
- **Files touched:** `packages/viz/src/views/WaterfallView/rollup.ts`
- **Depends on:** BW-16-01
- **Acceptance:** Totals row equals sum over file (test). Plus the Definition of Done.
- **Out of scope:** Billing integration
- **Estimate:** S

## Component tickets

### BW-16-C01 · ProgressBar (atom)

- **Goal:** Determinate or indeterminate progress.
- **Files touched:** `packages/ui/src/atoms/ProgressBar/{ProgressBar.tsx,ProgressBar.module.css,ProgressBar.test.tsx,ProgressBar.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-16-C02 · AgentCallViewer (viewer)

- **Goal:** One agent or API call: request, response, timing, cost and result.
- **Files touched:** `packages/viewers/src/AgentCallViewer/{AgentCallViewer.tsx,AgentCallViewer.module.css,AgentCallViewer.test.tsx,AgentCallViewer.stories.tsx,index.ts,README.md}`, export line in `packages/viewers/src/index.ts`, `packages/viewers/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** PropertyRow (BW-09-C03), CodeViewer (BW-08-C13), Amount (BW-08-C03), Timestamp (BW-08-C04); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-16-C03 · WaterfallView (viz)

- **Goal:** One bar per agent or API call: start, duration, cost and result, with a totals row.
- **Files touched:** `packages/viz/src/views/WaterfallView/{WaterfallView.tsx,WaterfallView.module.css,WaterfallView.test.tsx,WaterfallView.stories.tsx,index.ts,README.md}`, export line in `packages/viz/src/views/index.ts`, `packages/viz/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** VizAxis (BW-13-C02), VizTooltip (BW-11-C06), Amount (BW-08-C03), Badge (BW-05-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M

### BW-16-C04 · Runs (view)

- **Goal:** Agent runs grouped by tool and result, with totals.
- **Files touched:** `packages/shell/src/views/Runs/{Runs.tsx,Runs.module.css,Runs.test.tsx,Runs.stories.tsx,index.ts,README.md}`, export line in `packages/shell/src/views/index.ts`, `packages/shell/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** ListRow (BW-05-C10), Badge (BW-05-C02), BW-16-01; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; Selecting a run highlights its bar in the waterfall. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S
