# M20 · Burn Icons (optional)

Our own ~42-icon set on a strict grid, generated into a React package and swapped in via the registry.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-20-01 · Grid spec and template

- **Goal:** 24px grid template SVG, keylines and the rules in 06-icons, in Figma and as SVG.
- **Files touched:** `packages/burn-icons/spec/{grid.svg,keylines.svg,README.md}`
- **Depends on:** none
- **Acceptance:** Template matches 06-icons exactly; reviewed by Storm. Plus the Definition of Done.
- **Out of scope:** Drawing icons
- **Estimate:** S

### BW-20-02 · Draw icons batch 1: chrome

- **Goal:** explorer, search, entities, timeline, graph, settings, close, chevron-right, chevron-down, more, plus.
- **Files touched:** `packages/burn-icons/svg/*.svg`
- **Depends on:** BW-20-01
- **Acceptance:** Every icon passes the 16px review sheet and lint script (grid, stroke, caps). Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** M

### BW-20-03 · Draw icons batch 2: actions

- **Goal:** filter, sort, copy, check, external-link, split, maximize, pin, refresh, play, pause.
- **Files touched:** `packages/burn-icons/svg/*.svg`
- **Depends on:** BW-20-01
- **Acceptance:** Same as batch 1. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** M

### BW-20-04 · Draw icons batch 3: status

- **Goal:** warning, error, info, step, seal, publish, agent, cost, flow, heatmap.
- **Files touched:** `packages/burn-icons/svg/*.svg`
- **Depends on:** BW-20-01
- **Acceptance:** Same as batch 1. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** M

### BW-20-05 · Draw icons batch 4: domain

- **Goal:** wallet, token, transaction, program, receipt, observation, hypothesis, derived, trace, replay.
- **Files touched:** `packages/burn-icons/svg/*.svg`
- **Depends on:** BW-20-01
- **Acceptance:** Same as batch 1. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** M

### BW-20-06 · SVGO pipeline and SVG lint

- **Goal:** SVGO config plus a script checking viewBox, stroke width, caps, joins and no fills.
- **Files touched:** `packages/burn-icons/{svgo.config.mjs,scripts/lint-svg.ts}`
- **Depends on:** BW-20-01
- **Acceptance:** A bad SVG (stroke 2, fill set) fails with the rule named. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-20-07 · Generated React package

- **Goal:** Script turns SVGs into typed React components and a registry set.
- **Files touched:** `packages/burn-icons/scripts/generate.ts`, `packages/burn-icons/src/generated/*`
- **Depends on:** BW-20-06
- **Acceptance:** Generated output is deterministic; tree-shakable; one component per icon. Plus the Definition of Done.
- **Out of scope:** Hand-editing generated files
- **Estimate:** S

### BW-20-08 · Registry swap and parity

- **Goal:** Add `burn` as an icon set; setting switches Lucide → Burn with no call-site change.
- **Files touched:** `packages/icons/src/sets/burn.ts`, `packages/icons/src/registry.ts`
- **Depends on:** BW-20-07
- **Acceptance:** Every IconName maps in both sets (test); workshop shows a side-by-side sheet at 14/16/20. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S
