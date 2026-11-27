# M11 · Graph View

Obsidian-style knowledge graph: local and global, filters by kind, tier, confidence and time, colour groups, shared selection with the map.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-11-01 · sigma skin

- **Goal:** Node, edge and label styles from tokens; refresh on theme change.
- **Files touched:** `packages/themes/src/skins/sigma.ts`
- **Depends on:** M10
- **Acceptance:** Theme switch recolours the map without rebuilding the graph. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-11-02 · Layout worker

- **Goal:** ForceAtlas2 in a web worker; positions cached per case.
- **Files touched:** `packages/viz/src/layout/layout.worker.ts`
- **Depends on:** BW-10-01
- **Acceptance:** Main thread never blocks > 50ms during layout. Plus the Definition of Done.
- **Out of scope:** Manual pinning
- **Estimate:** M

### BW-11-03 · Camera controls (shared)

- **Goal:** Zoom, fit and focus-selection in a corner Toolbar, shared by GraphView and OperationMap.
- **Files touched:** `packages/viz/src/parts/Camera/*`
- **Depends on:** Toolbar (BW-08-C07)
- **Acceptance:** Keyboard reachable; fit frames all nodes. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-11-04 · Graph projection

- **Goal:** Projection for GraphView: global (whole index) and local (depth 1–3 around the selection), honouring filters.
- **Files touched:** `packages/viz/src/projections/graph.ts`
- **Depends on:** BW-04-14
- **Acceptance:** Local depth-2 opens within budget; global matches node count of the index minus filtered kinds. Plus the Definition of Done.
- **Out of scope:** Layout (shared worker)
- **Estimate:** S

### BW-11-05 · Graph filter model

- **Goal:** Filters by node kind, edge kind, tier, minimum confidence and time window, saved per view in view state.
- **Files touched:** `packages/viz/src/views/GraphView/filters.ts`
- **Depends on:** BW-11-04, BW-07-03
- **Acceptance:** Each filter narrows the projection correctly (tests); filter change re-renders within budget. Plus the Definition of Done.
- **Out of scope:** Saved queries (M17)
- **Estimate:** S

### BW-11-06 · Colour groups

- **Goal:** Obsidian-style groups: an ordered list of `{query, colour token}` rules; first match colours the node; legend lists them.
- **Files touched:** `packages/viz/src/views/GraphView/groups.ts`
- **Depends on:** BW-11-05
- **Acceptance:** Rule order respected; colours only from `--viz-group-*` tokens; groups persist with the view. Plus the Definition of Done.
- **Out of scope:** Free colour pickers
- **Estimate:** S

### BW-11-07 · One index, two views

- **Goal:** OperationMap and GraphView read the same index and selection store; selecting a wallet in either highlights it in both, and in popouts.
- **Files touched:** `packages/viz/test/graph-map-sync.test.tsx`
- **Depends on:** GraphView (BW-11-C07), BW-10-03
- **Acceptance:** Contract harness passes for GraphView; once OperationMap lands (M12) it joins the same test. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** XS

### BW-11-08 · Graph View perf harness

- **Goal:** Measure global view at 20k nodes / 60k edges and local view open time in CI.
- **Files touched:** `apps/web/e2e/perf/graph.perf.ts`
- **Depends on:** GraphView (BW-11-C07), BW-04-16
- **Acceptance:** Budgets from 08-guardrails; > 10% regression fails. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

## Component tickets

### BW-11-C01 · Slider (atom)

- **Goal:** Radix slider, single or range, for confidence and time filters. Shows values in Mono.
- **Files touched:** `packages/ui/src/atoms/Slider/{Slider.tsx,Slider.module.css,Slider.test.tsx,Slider.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-11-C02 · Legend (molecule)

- **Goal:** A key for colours and line styles in a viz view.
- **Files touched:** `packages/ui/src/molecules/Legend/{Legend.tsx,Legend.module.css,Legend.test.tsx,Legend.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Swatch (BW-03-C01), Text (BW-02-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-11-C03 · FilterGroup (molecule)

- **Goal:** A titled list of checkable values with counts and swatches (node kinds, edge kinds, tiers).
- **Files touched:** `packages/ui/src/molecules/FilterGroup/{FilterGroup.tsx,FilterGroup.module.css,FilterGroup.test.tsx,FilterGroup.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Swatch (BW-03-C01), Text (BW-02-C02), Badge (BW-05-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, disabled, empty plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-11-C04 · ColorGroupRow (molecule)

- **Goal:** One colour-group rule: query text, swatch from the group palette, move up/down, delete.
- **Files touched:** `packages/ui/src/molecules/ColorGroupRow/{ColorGroupRow.tsx,ColorGroupRow.module.css,ColorGroupRow.test.tsx,ColorGroupRow.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** TextInput (BW-06-C01), Swatch (BW-03-C01), IconButton (BW-05-C07); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-11-C05 · FilterPanel (organism)

- **Goal:** Generic filter stack: FilterGroups, Sliders and colour-group rules, with reset.
- **Files touched:** `packages/ui/src/organisms/FilterPanel/{FilterPanel.tsx,FilterPanel.module.css,FilterPanel.test.tsx,FilterPanel.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** FilterGroup (BW-11-C03), ColorGroupRow (BW-11-C04), SectionHeader (BW-05-C11); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M

### BW-11-C06 · VizTooltip (viz)

- **Goal:** The hover readout for every chart: same layout everywhere.
- **Files touched:** `packages/viz/src/parts/VizTooltip/{VizTooltip.tsx,VizTooltip.module.css,VizTooltip.test.tsx,VizTooltip.stories.tsx,index.ts,README.md}`, export line in `packages/viz/src/parts/index.ts`, `packages/viz/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-11-C07 · GraphView (viz)

- **Goal:** Obsidian-style knowledge graph over the index: local (depth 1–3 around the selection) or global, with FilterPanel, colour groups and the shared camera.
- **Files touched:** `packages/viz/src/views/GraphView/{GraphView.tsx,GraphView.module.css,GraphView.test.tsx,GraphView.stories.tsx,index.ts,README.md}`, export line in `packages/viz/src/views/index.ts`, `packages/viz/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** FilterPanel (BW-11-C05), Legend (BW-11-C02), VizTooltip (BW-11-C06); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M
