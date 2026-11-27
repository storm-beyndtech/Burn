# M13 · Timeline

visx timeline with brushing into the shared time window.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-13-01 · Brush to time window

- **Goal:** Brushing the timeline writes the shared timeWindow; FilterChip shows it.
- **Files touched:** `packages/viz/src/views/TimelineView/brush.ts`
- **Depends on:** TimelineView (BW-13-C03)
- **Acceptance:** Map and Sankey filter live; clearing restores. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

## Component tickets

### BW-13-C01 · FilterChip (molecule)

- **Goal:** A removable filter: time window, entity or tag.
- **Files touched:** `packages/ui/src/molecules/FilterChip/{FilterChip.tsx,FilterChip.module.css,FilterChip.test.tsx,FilterChip.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02), IconButton (BW-05-C07); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-13-C02 · VizAxis (viz)

- **Goal:** Axis ticks and labels styled from tokens (visx axis).
- **Files touched:** `packages/viz/src/parts/VizAxis/{VizAxis.tsx,VizAxis.module.css,VizAxis.test.tsx,VizAxis.stories.tsx,index.ts,README.md}`, export line in `packages/viz/src/parts/index.ts`, `packages/viz/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-13-C03 · TimelineView (viz)

- **Goal:** Events on a time axis. Brushing sets the shared time window.
- **Files touched:** `packages/viz/src/views/TimelineView/{TimelineView.tsx,TimelineView.module.css,TimelineView.test.tsx,TimelineView.stories.tsx,index.ts,README.md}`, export line in `packages/viz/src/views/index.ts`, `packages/viz/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** VizAxis (BW-13-C02), VizTooltip (BW-11-C06), FilterChip (BW-13-C01); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M
