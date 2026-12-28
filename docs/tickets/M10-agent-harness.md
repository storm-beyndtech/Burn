# M10 · Agent harness

Burn's core as an MCP server, so agents trace through the same knowledge graph analysts see: run budgets and capabilities, proposals that never become observed records on their own, the run log with its waterfall and Runs views, and a prompt-injection test suite (ADR-026).

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-10-01 · agent-runs.jsonl schema

- **Goal:** AgentRun schema: one tool call of an agent run, with id, run, tool, start, end, cost {credits, usd}, result, reason, receipts, producedIds, request and response. It replaces the first shape from ADR-021, and everything that reads a run moves with it.
- **Files touched:** `packages/case-model/src/schema/agent-run.ts`, `packages/case-model/schema/case-format.schema.json`, `packages/case-model/test/schema.test.ts`, `packages/case-model/test/schema-conformance.test.ts`, `packages/fixtures/scripts/generate.ts`, `packages/fixtures/test/generate.test.ts`, `packages/viz/src/projections/timeline.ts`, `packages/viz/test/timeline.test.ts`, `packages/viz/src/views/TimelineView/{TimelineView.tsx,TimelineView.module.css,TimelineView.test.tsx,README.md}`
- **Depends on:** M4
- **Acceptance:** Fixture generator emits a realistic runs file; a call that failed, timed out or was refused says why; the timeline draws the new shape; tests. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-10-02 · Cost rollup

- **Goal:** Totals by tool, by result and by hour.
- **Files touched:** `packages/viz/src/views/WaterfallView/rollup.ts`, `packages/viz/test/rollup.test.ts`
- **Depends on:** BW-10-01
- **Acceptance:** Totals row equals sum over file (test); a call with no known price is counted as unpriced, never as free. Plus the Definition of Done.
- **Out of scope:** Billing integration
- **Estimate:** S

### BW-10-03 · burn-mcp server

- **Goal:** Burn's core as an MCP server over stdio, with tool groups for reading the case, fetching chain data, analysing and proposing.
- **Files touched:** `crates/burn-mcp/**`, `Cargo.toml` (workspace member), `Cargo.lock`
- **Depends on:** BW-05-08, BW-10-01
- **Acceptance:** No tool can create an observed record (tested); chain-sourced text is returned only in structured data fields; the MCP SDK choice and its licence have an intake note. Plus the Definition of Done.
- **Out of scope:** A chat UI; bundling a model
- **Estimate:** L

### BW-10-04 · Run budgets and capabilities

- **Goal:** Per-run limits on RPC calls and cost, and on/off capabilities per tool group.
- **Files touched:** `crates/burn-mcp/**`
- **Depends on:** BW-10-03
- **Acceptance:** Exceeding a limit stops the tool with a recorded reason; a disabled tool group is refused and logged. Plus the Definition of Done.
- **Out of scope:** Billing
- **Estimate:** M

### BW-10-05 · Harness run log

- **Goal:** The harness appends every tool call to `agent-runs.jsonl` in the case folder.
- **Files touched:** `crates/burn-mcp/**`, `packages/case-model/test/rust-run-log.test.ts`, `biome.json` (the formatter leaves the recorded log as Rust writes it)
- **Depends on:** BW-10-03, BW-10-01
- **Acceptance:** Each line matches the agent-runs schema with the receipts touched, cost and result; the waterfall view loads a log the harness wrote. Plus the Definition of Done.
- **Out of scope:** Viewing logs
- **Estimate:** S

### BW-10-06 · Proposals and review

- **Goal:** Agent output lands as a derived or hypothesis proposal with its run ID and cited receipts. People accept or reject it with commands.
- **Files touched:** `packages/case-model/src/proposals/**`, `packages/case-model/src/index.ts`, `packages/case-model/schema/case-format.schema.json`, `packages/case-model/test/{proposals,schema-conformance}.test.ts`, `packages/shell/src/commands/proposals.ts`, `packages/shell/src/index.ts`, `packages/shell/test/proposals.test.ts`, `crates/burn-mcp/**`
- **Depends on:** BW-10-05, BW-07-04
- **Acceptance:** Nothing becomes observed without a fetch from the core; accept and reject are commands with default keys, which BW-07-05 binds; an accepted derived finding is a claim and a hypothesis is a hypothesis record, never an observation (ADR-031); an accepted proposal keeps its run ID. Plus the Definition of Done.
- **Out of scope:** Auto-accept rules
- **Estimate:** M

### BW-10-07 · Prompt-injection test suite

- **Goal:** Synthetic token names, memos, metadata and program logs that carry instructions, run through every harness tool.
- **Files touched:** `crates/burn-mcp/tests/injection/**`, `crates/burn-mcp/README.md`
- **Depends on:** BW-10-03
- **Acceptance:** Each case documents its attack; hostile strings come back only as data fields; the suite runs in CI. Plus the Definition of Done.
- **Out of scope:** Model-side defences
- **Estimate:** M

### BW-10-08 · The agents in the workspace

- **Goal:** The waterfall gets a tab in the centre with Runs beside it, and a call picked in either shows in the Inspector's place. Without this the milestone's views are in no layout, and nothing in the plan put them there.
- **Files touched:** `apps/web/src/{views.tsx,App.test.tsx}`, `apps/web/package.json` (the viewers package), `packages/themes/package.json` (nothing in it but its CSS has side effects, so the skin of the text editor loads with it), `packages/shell/src/layout/default-arrangement.ts` and `packages/shell/src/chrome/Workspace/index.tsx` and `packages/shell/test/views-registry.test.ts` (the tab and its icon), `apps/web/e2e/{views,mobile,workspace}.spec.ts`, `apps/web/e2e/{frame,theme-picker}.spec.ts-snapshots/**` (the frame shows the tab)
- **Depends on:** BW-10-C02, BW-10-C03, BW-10-C04, BW-09-07
- **Acceptance:** A call picked in Runs is highlighted in the waterfall and shows its request in the Inspector's place (e2e); something of the case picked after it brings the Inspector back (e2e); the text editor is not in the app's first load. Plus the Definition of Done.
- **Out of scope:** A tab of its own for a call (it opens as other files do, M9 part 2); accepting a proposal in the app (BW-07-05 and M11); the Agent Ops mode (M13)
- **Estimate:** S

### BW-10-09 · The speed test runs on its own

- **Goal:** The 20ms limit on a depth-2 query was measured while eleven other test suites used the same cores, so on one of the slower machines of GitHub it failed twice for code that had not changed. The limit stays; the big fixture's tests now run after the others, and the timed one after those, alone.
- **Files touched:** `package.json`, `packages/fixtures/package.json`, `packages/fixtures/test/query.test.ts`
- **Depends on:** BW-04-14
- **Acceptance:** `pnpm test` still runs every test of every package, once (counted before and after); no limit and no timeout is changed; the check passes on GitHub. Plus the Definition of Done.
- **Out of scope:** The limits themselves; the benchmarks (BW-04-16)
- **Estimate:** XS

BW-10-10 comes from Storm on 2026-12-27, on the agents tab with the pane open.

### BW-10-10 · The totals in a narrow panel

- **Goal:** With the pane open the foot of the waterfall stacked its results three deep between two empty columns, and took their height from the calls. It has two lines there: the calls, their time and their cost, then the results side by side. A tooltip open while the panel narrows stays inside it.
- **Files touched:** `packages/viz/src/views/WaterfallView/**`, `apps/workshop/__vis__/**`
- **Depends on:** BW-10-C03
- **Acceptance:** At 1440px with the pane open the foot is two lines on the made-up case of 2,000 calls, and one line in a wide panel (test); no figure is left out. Plus the Definition of Done.
- **Out of scope:** The list of runs beside it
- **Estimate:** XS

## Component tickets

### BW-10-C01 · ProgressBar (atom)

- **Goal:** Determinate or indeterminate progress.
- **Files touched:** `packages/ui/src/atoms/ProgressBar/{ProgressBar.tsx,ProgressBar.module.css,ProgressBar.test.tsx,ProgressBar.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-10-C02 · AgentCallViewer (viewer)

- **Goal:** One agent or API call: request, response, timing, cost and result.
- **Files touched:** `packages/viewers/src/AgentCallViewer/{AgentCallViewer.tsx,AgentCallViewer.module.css,AgentCallViewer.test.tsx,AgentCallViewer.stories.tsx,index.ts,README.md}`, export line in `packages/viewers/src/index.ts`, `packages/viewers/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table), `packages/viewers/src/AgentCallViewer/indent-json.ts` (JSON opened out with every digit kept), `packages/viewers/src/CodeViewer/**` (`bare`, for the request and the response)
- **Depends on:** SubjectHeader (BW-09-C27), SectionHeader (BW-06-C06), Badge (BW-06-C01), PropertyRow (BW-09-C10), CodeViewer (BW-09-C18), Amount (BW-09-C02), Timestamp (BW-06-C04); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-10-C03 · WaterfallView (viz)

- **Goal:** One bar per agent or API call: start, duration, cost and result, with a totals row.
- **Files touched:** `packages/viz/src/views/WaterfallView/{WaterfallView.tsx,WaterfallView.module.css,WaterfallView.test.tsx,WaterfallView.stories.tsx,index.ts,README.md}`, export line in `packages/viz/src/views/index.ts`, `packages/viz/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** VizAxis (BW-06-C17), VizTooltip (BW-06-C13), Amount (BW-09-C02), Badge (BW-06-C01); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M

### BW-10-C04 · Runs (view)

- **Goal:** Agent runs grouped by tool and result, with totals.
- **Files touched:** `packages/shell/src/views/Runs/{Runs.tsx,Runs.module.css,Runs.test.tsx,Runs.stories.tsx,index.ts,README.md}`, export line in `packages/shell/src/views/index.ts`, `packages/shell/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** ListRow (BW-07-C08), Badge (BW-06-C01), BW-10-01; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; Selecting a run highlights its bar in the waterfall. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S
