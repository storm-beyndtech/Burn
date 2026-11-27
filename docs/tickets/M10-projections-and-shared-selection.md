# M10 · Projections and shared selection

Operation and timeline projections over the knowledge graph, and one selection store every view reads.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-10-01 · Operation projection

- **Goal:** Projection of the knowledge graph to entities plus funds and signs-for edges with amounts and time, for the map, Sankey and heatmap.
- **Files touched:** `packages/viz/src/projections/operation.ts`
- **Depends on:** BW-04-14
- **Acceptance:** Fixture projects within budget; edge totals equal ledger sums (test); updates incrementally through `subscribe`. Plus the Definition of Done.
- **Out of scope:** Layout
- **Estimate:** M

### BW-10-02 · Event timeline projection

- **Goal:** Time-sorted events (transfers, observations, agent runs) with node ids, from the index.
- **Files touched:** `packages/viz/src/projections/timeline.ts`
- **Depends on:** BW-10-01
- **Acceptance:** Binary search by time; tests. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-10-03 · Selection store

- **Goal:** zustand store: selectedIds and hoveredId (knowledge-graph node ids), timeWindow; shared by every view, the Inspector and popouts.
- **Files touched:** `packages/viz/src/store/selection.ts`
- **Depends on:** BW-10-01
- **Acceptance:** No view imports another view (lint); selection syncs into popout windows; tests. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-10-04 · Cross-view contract harness

- **Goal:** Test harness that mounts two dummy views and checks selection sync.
- **Files touched:** `packages/viz/test/contract.test.tsx`
- **Depends on:** BW-10-03
- **Acceptance:** Each later view adds itself to the harness. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S
