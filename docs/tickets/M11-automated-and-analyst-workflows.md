# M11 · Automated and analyst workflows

Funding backtrace, common-funder and timing clusters and timeline reconstruction as core workflows that both agents (as harness tools) and analysts (as one-click pivots) run, with tiered, receipt-backed output; CaseSource write and rename, saved queries, repeatable traces, the credit cost meter, the analyst log and claim-to-receipt audits.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-11-01 · ApiSource (read-only)

- **Goal:** CaseSource and pivot backend over the Rugburn scan API, with the user's own key held by the platform (OS keychain on desktop, session-only on web). Every request reports its credit cost.
- **Files touched:** `packages/sources/src/ApiSource.ts`
- **Depends on:** BW-04-04
- **Acceptance:** Passes the CaseSource contract suite against a recorded mock; keys never logged or serialised (test); every call returns `{data, credits}`. Plus the Definition of Done.
- **Out of scope:** Write operations
- **Estimate:** M

### BW-11-02 · CaseSource write and rename

- **Goal:** Add `write(path, bytes)` and `rename(from, to)` to `CaseSource`, with `capabilities.write` so read-only sources say so. FixtureSource implements them in memory; ApiSource stays read-only.
- **Files touched:** `packages/case-model/src/sources/{CaseSource,FixtureSource,contract}.ts`, `packages/case-model/test/case-source.test.ts`
- **Depends on:** BW-04-04
- **Acceptance:** Contract suite covers write, rename and the read-only error; a write fires one `watch()` change and the index updates; writes outside the case root are rejected. Plus the Definition of Done.
- **Out of scope:** Delete; conflict resolution
- **Estimate:** S

### BW-11-03 · Pivot engine

- **Goal:** One-click pivots on any entity: funders (who funded it, n hops), siblings (wallets funded the same way within a window), timing pattern (activity histogram and co-timed wallets). Runs on the local index first; 'fetch more' uses ApiSource.
- **Files touched:** `packages/case-model/src/pivots/*.ts`
- **Depends on:** BW-04-14, BW-11-01
- **Acceptance:** Golden tests on the launch-desk fixture (finds the desk siblings); local pivots cost 0 credits; fetch pivots return an estimate before running. Plus the Definition of Done.
- **Out of scope:** New pivot types
- **Estimate:** M

### BW-11-04 · Pivot commands and bar

- **Goal:** `pivot.funders`, `pivot.siblings`, `pivot.timing` commands; PivotBar in the Inspector; results open in a QueryResult tab and highlight in Graph and Map.
- **Files touched:** `packages/shell/src/commands/pivots.ts`, `packages/shell/src/views/Inspector/*`
- **Depends on:** PivotBar (BW-11-C02), QueryResultViewer (BW-11-C06), BW-11-03
- **Acceptance:** One click from a wallet to a result tab; result selection syncs to both graph views. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-11-05 · Saved queries

- **Goal:** Queries saved as JSON files in the case's `queries/` folder (the query API's options plus a name and note); runnable from the palette and the SavedQueries view.
- **Files touched:** `packages/case-model/src/queries/*.ts`
- **Depends on:** BW-04-14, BW-11-02
- **Acceptance:** Saving and re-running returns identical results on an unchanged case; files diff cleanly in git. Plus the Definition of Done.
- **Out of scope:** A text query language
- **Estimate:** S

### BW-11-06 · Repeatable traces

- **Goal:** A trace is an ordered list of pivots and queries with parameters, saved in `traces/`; re-running shows a diff against the last run (new, gone, changed nodes).
- **Files touched:** `packages/case-model/src/traces/*.ts`
- **Depends on:** BW-11-03, BW-11-05
- **Acceptance:** Re-run on an edited fixture shows the exact added/removed set; each step records cost and duration. Plus the Definition of Done.
- **Out of scope:** Scheduling
- **Estimate:** M

### BW-11-07 · Credit cost meter

- **Goal:** Estimate before, actual after, running total per case against a budget; confirmation Dialog above a threshold; StatusBar shows the meter.
- **Files touched:** `packages/shell/src/cost/*`
- **Depends on:** CostMeter (BW-11-C05), Dialog (BW-11-C01), BW-11-01
- **Acceptance:** No API call happens without an estimate; going over budget blocks with a clear message; totals match the sum of call records (test). Plus the Definition of Done.
- **Out of scope:** Billing
- **Estimate:** S

### BW-11-08 · Analyst log

- **Goal:** Every pivot, query, trace run, tier change and claim edit appends to `analyst-log.jsonl` with time, action, ids, cost and a reason. Claim-affecting actions ask for the reason inline.
- **Files touched:** `packages/case-model/src/log/*.ts`, `packages/shell/src/log/*.ts`
- **Depends on:** BW-11-03, BW-11-02
- **Acceptance:** Log is append-only (test); replaying the log reproduces the trace list; reasons required where specified. Plus the Definition of Done.
- **Out of scope:** Multi-user attribution
- **Estimate:** S

### BW-11-09 · Claim to receipt audit

- **Goal:** Check that every claim links to at least one receipt (tx or observation) and that receipts resolve; the Publish mode and a CI-style command report gaps by tier.
- **Files touched:** `packages/case-model/src/audit/claims.ts`, `packages/shell/src/commands/audit.ts`
- **Depends on:** BW-09-05
- **Acceptance:** Fixture with planted gaps reports each one with file and position; passing case reports zero. Plus the Definition of Done.
- **Out of scope:** Auto-fixing
- **Estimate:** S

### BW-11-10 · Funding backtrace

- **Goal:** Walk funding sources back up to N hops, stopping at addresses that look like services, with every step a receipt.
- **Files touched:** `crates/burn-core/src/workflows/backtrace/**`, `crates/burn-core/tests/backtrace.rs`
- **Depends on:** BW-05-05
- **Acceptance:** Output is tiered (observed hops, derived paths); a stop is stated as "not linked within N hops", never as "unrelated"; golden tests use recorded responses. Plus the Definition of Done.
- **Out of scope:** Identity attribution
- **Estimate:** L

### BW-11-11 · Common-funder and timing clusters

- **Goal:** Group addresses by shared funders and by same-slot or near-slot behaviour.
- **Files touched:** `crates/burn-core/src/workflows/clusters/**`, `crates/burn-core/tests/clusters.rs`
- **Depends on:** BW-11-10
- **Acceptance:** Clusters are derived, never observed; the parameters used are recorded in the output. Plus the Definition of Done.
- **Out of scope:** Labelling clusters as people or entities
- **Estimate:** M

### BW-11-12 · Timeline reconstruction

- **Goal:** Order a case's events by slot and block time, with derived intervals marked derived and off-chain events cited.
- **Files touched:** `crates/burn-core/src/workflows/timeline/**`, `crates/burn-core/tests/timeline.rs`
- **Depends on:** BW-05-05
- **Acceptance:** Off-chain events never count as chain-verified; intervals carry both endpoints' receipts. Plus the Definition of Done.
- **Out of scope:** Rendering
- **Estimate:** M

### BW-11-13 · Workflows as harness tools

- **Goal:** Expose backtrace, clusters and timeline as MCP tools with budgets.
- **Files touched:** `crates/burn-mcp/src/tools/workflows.rs`, `crates/burn-mcp/tests/workflows.rs`
- **Depends on:** BW-11-10, BW-11-11, BW-11-12, BW-10-04
- **Acceptance:** Each tool's output lands as a proposal; budgets apply. Plus the Definition of Done.
- **Out of scope:** New workflows
- **Estimate:** S

### BW-11-14 · From reported to observed

- **Goal:** Give a reported transfer a way up. For a row with no signature, Burn searches the chain for transactions that fit its wallets, amount and day, and shows each beside the row with what agrees and what doesn't. The investigator confirms one, and the row gets its signature and receipt. A case from another investigator can then be brought to Burn's standard.
- **Files touched:** `packages/case-model/src/audit/reported.ts`, `packages/case-model/test/**`, `packages/shell/src/commands/audit.ts`
- **Depends on:** BW-07-23, BW-11-01, BW-11-02, BW-11-08, BW-11-09
- **Acceptance:** Nothing is confirmed without the investigator, one match or many (test); a match states the wallets, the amount to the lamport and the time against what the row says, and a failed transaction is never one (tests); finding none says which wallets and days were searched and what wasn't covered (test); confirming writes the signature into the row and saves the receipt, so the row and the receipt's own transfer are one transfer, now observed (test); each confirmation is in the analyst log with its reason (test); the claim audit counts what is still reported (test). Plus the Definition of Done.. Plus the Definition of Done.
- **Out of scope:** Guessing a wallet or an amount the row leaves out; confirming in bulk; launches
- **Estimate:** M

## Component tickets

### BW-11-C01 · Dialog (molecule)

- **Goal:** A Radix dialog, used only for confirmations and permission prompts (never for content).
- **Files touched:** `packages/ui/src/molecules/Dialog/{Dialog.tsx,Dialog.module.css,Dialog.test.tsx,Dialog.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Surface (BW-02-C01), Text (BW-02-C02), Button (BW-07-C05); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, focus, loading plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-11-C02 · PivotBar (molecule)

- **Goal:** One-click pivots for the selected entity (Funders, Siblings, Timing), each with its credit estimate.
- **Files touched:** `packages/ui/src/molecules/PivotBar/{PivotBar.tsx,PivotBar.module.css,PivotBar.test.tsx,PivotBar.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Button (BW-07-C05), Amount (BW-09-C02), Tooltip (BW-03-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled, loading plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-11-C03 · TraceStep (molecule)

- **Goal:** One step of a trace: number, action, params, result count, diff vs last run, cost, status.
- **Files touched:** `packages/ui/src/molecules/TraceStep/{TraceStep.tsx,TraceStep.module.css,TraceStep.test.tsx,TraceStep.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Text (BW-02-C02), Mono (BW-02-C03), Badge (BW-06-C01), Amount (BW-09-C02), Spinner (BW-07-C03); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, loading, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-11-C04 · LogEntry (molecule)

- **Goal:** One analyst-log line: time, action, linked ids, cost, reason.
- **Files touched:** `packages/ui/src/molecules/LogEntry/{LogEntry.tsx,LogEntry.module.css,LogEntry.test.tsx,LogEntry.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Timestamp (BW-06-C04), Text (BW-02-C02), Mono (BW-02-C03), Amount (BW-09-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, empty plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-11-C05 · CostMeter (molecule)

- **Goal:** Credits spent against the case budget, plus the pending estimate. Warning tone near the limit.
- **Files touched:** `packages/ui/src/molecules/CostMeter/{CostMeter.tsx,CostMeter.module.css,CostMeter.test.tsx,CostMeter.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Amount (BW-09-C02), ProgressBar (BW-10-C01), Tooltip (BW-03-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-11-C06 · QueryResultViewer (viewer)

- **Goal:** Result of a pivot, query or trace: DataTable plus a header with the query, counts, cost and 'save as query'.
- **Files touched:** `packages/viewers/src/QueryResultViewer/{QueryResultViewer.tsx,QueryResultViewer.module.css,QueryResultViewer.test.tsx,QueryResultViewer.stories.tsx,index.ts,README.md}`, export line in `packages/viewers/src/index.ts`, `packages/viewers/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** DataTable (BW-09-C13), PaneHeader (BW-09-C06), Toolbar (BW-06-C07), Amount (BW-09-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-11-C07 · SavedQueries (view)

- **Goal:** Saved queries and traces in the case, runnable with one click, with last-run time and cost.
- **Files touched:** `packages/shell/src/views/SavedQueries/{SavedQueries.tsx,SavedQueries.module.css,SavedQueries.test.tsx,SavedQueries.stories.tsx,index.ts,README.md}`, export line in `packages/shell/src/views/index.ts`, `packages/shell/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** ListRow (BW-07-C08), TraceStep (BW-11-C03), BW-11-05, BW-11-06; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; Run, re-run and diff work from the list. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-11-C08 · AnalystLog (view)

- **Goal:** The analyst log, newest first, filterable by action and entity.
- **Files touched:** `packages/shell/src/views/AnalystLog/{AnalystLog.tsx,AnalystLog.module.css,AnalystLog.test.tsx,AnalystLog.stories.tsx,index.ts,README.md}`, export line in `packages/shell/src/views/index.ts`, `packages/shell/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** LogEntry (BW-11-C04), SearchField (BW-07-C14), BW-11-08; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty, loading plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; Live-updates as actions happen; clicking an id selects it. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S
