# M12 · Operation map

sigma.js operation map over the same index, with replay and a perf harness.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-12-01 · Replay engine

- **Goal:** Time cursor drives visible edges; reduced motion shows order without particles.
- **Files touched:** `packages/viz/src/views/OperationMap/replay.ts`
- **Depends on:** Scrubber (BW-12-C01)
- **Acceptance:** Seek to any time in < 16ms on the 5k fixture. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** M

### BW-12-02 · Map perf harness

- **Goal:** CI job measuring p95 frame time, idle paints and open time on the 5k/20k fixture.
- **Files touched:** `apps/web/e2e/perf/map.perf.ts`, `.github/workflows/perf.yml`
- **Depends on:** OperationMap (BW-12-C02)
- **Acceptance:** Numbers posted as a PR comment-free artifact; > 10% regression fails. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** M

## Component tickets

### BW-12-C01 · Scrubber (viz)

- **Goal:** Time cursor, play/pause and step for replay, bound to the shared time window.
- **Files touched:** `packages/viz/src/parts/Scrubber/{Scrubber.tsx,Scrubber.module.css,Scrubber.test.tsx,Scrubber.stories.tsx,index.ts,README.md}`, export line in `packages/viz/src/parts/index.ts`, `packages/viz/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** IconButton (BW-05-C07), Timestamp (BW-08-C04); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-12-C02 · OperationMap (viz)

- **Goal:** sigma.js map of entities and funds/signs-for edges from the knowledge graph, with replay and the shared camera controls.
- **Files touched:** `packages/viz/src/views/OperationMap/{OperationMap.tsx,OperationMap.module.css,OperationMap.test.tsx,OperationMap.stories.tsx,index.ts,README.md}`, export line in `packages/viz/src/views/index.ts`, `packages/viz/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Toolbar (BW-08-C07), Legend (BW-11-C02), Scrubber (BW-12-C01); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M
