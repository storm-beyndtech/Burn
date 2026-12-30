# M06 · Knowledge-graph views

The first visual milestone: Graph View, the operation map and the timeline, all projections of the one knowledge-graph index, ported from the replay with spatial continuity (09-visualization). One selection store every view reads, the views registry, the sigma skin, layout worker and shared camera controls, replay, brushing and perf harnesses (ADR-019, ADR-027).

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-06-01 · Views registry

- **Goal:** Views registry: `{id, title, icon, component, defaultPlacement, singleton, renderer, stateKey}` (see 02-architecture). The Explorer placeholder registers through it.
- **Files touched:** `packages/shell/src/registries/views.ts`, `packages/shell/src/chrome/Workspace/index.tsx` (renders views through the registry), `packages/shell/src/index.ts` (its export line), `packages/shell/{package.json,tsconfig.json,vitest.config.ts}` (the shell's first unit tests, type-checked), `packages/shell/test/views-registry.test.ts`
- **Depends on:** BW-02-08
- **Acceptance:** Registering a view is one entry; the Workspace renders every view through the registry, the placeholders included; the registry lists views in order for the ActivityBar, which shows them once ActivityBarItem lands (BW-07-C13); type tests for the entry shape. Plus the Definition of Done.
- **Out of scope:** Placement changes, hiding and popout (M7)
- **Estimate:** M

### BW-06-02 · View state store

- **Goal:** Each view keeps its UI state (scroll, expanded rows, camera, filters) in a store keyed by `stateKey`, so unmounting a view never loses it. Heavy views (map, graph) register with `renderer: 'always'`.
- **Files touched:** `packages/shell/src/layout/view-state.ts`, `packages/shell/src/index.ts` (its export line), `packages/shell/test/view-state.test.tsx`
- **Depends on:** BW-06-01
- **Acceptance:** Hide → show and moving to another group restore scroll and filters exactly (test per view type); popout joins the same test with popout windows (BW-07-16). Plus the Definition of Done.
- **Out of scope:** Persisting view state across reloads beyond the layout envelope
- **Estimate:** S

### BW-06-03 · Operation projection

- **Goal:** Projection of the knowledge graph to entities plus funds edges with amounts and time, and the payer, signer and cosigner roles with their transactions (ADR-031), for the map, Sankey and heatmap. Totals count funds only.
- **Files touched:** `packages/viz/src/projections/operation.ts`, `packages/viz/test/operation.test.ts`, and the package itself: `packages/viz/{package.json,tsconfig.json,vitest.config.ts,README.md}`, `packages/viz/src/{index.ts,parts/index.ts,views/index.ts}`
- **Depends on:** BW-04-14
- **Acceptance:** Fixture projects within budget; edge totals equal ledger sums (test); updates incrementally through `subscribe`. Plus the Definition of Done.
- **Out of scope:** Layout
- **Estimate:** M

### BW-06-04 · Event timeline projection

- **Goal:** Time-sorted events (transfers, observations, agent runs) with node ids, from the index.
- **Files touched:** `packages/viz/src/projections/timeline.ts`, `packages/viz/test/timeline.test.ts`, `packages/viz/src/index.ts` (its export line)
- **Depends on:** BW-06-03
- **Acceptance:** Binary search by time; tests. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-06-05 · Selection store

- **Goal:** zustand store: selectedIds and hoveredId (knowledge-graph node ids), timeWindow; shared by every view, the Inspector and popouts.
- **Files touched:** `packages/viz/src/store/selection.ts`, `packages/viz/test/selection.test.ts`, `packages/viz/package.json` (zustand), `packages/viz/src/index.ts` (its export line)
- **Depends on:** BW-06-03
- **Acceptance:** No view imports another view (lint); tests. Popout windows render from the main window's React tree and read the same store; their test comes with popout windows (BW-07-16). Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-06-06 · Cross-view contract harness

- **Goal:** Test harness that mounts two dummy views and checks selection sync.
- **Files touched:** `packages/viz/test/{contract.tsx,contract.test.tsx}` (the harness and its first run), `packages/viz/package.json` (test libraries)
- **Depends on:** BW-06-05
- **Acceptance:** Each later view adds itself to the harness. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-06-07 · sigma skin

- **Goal:** Node, edge and label styles from tokens; refresh on theme change.
- **Files touched:** `packages/themes/src/skins/sigma.ts`, `packages/themes/src/index.ts` (its export line), `packages/themes/test/sigma-skin.test.ts`
- **Depends on:** BW-06-03
- **Acceptance:** The skin is plain data read from the active theme, so a theme switch recolours the map through sigma's settings without rebuilding the graph (tested again in OperationMap, BW-06-C16); every built-in theme gives a complete skin (test). Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-06-08 · Layout worker

- **Goal:** ForceAtlas2 in a web worker, run incrementally: positions are per-view state cached per case, new or changed nodes are placed around the kept ones, and a full re-layout happens only through an explicit command (09-visualization, Spatial continuity).
- **Files touched:** `packages/viz/src/layout/{layout.worker.ts,layout.ts}` (the worker and the client that drives it), `packages/viz/test/layout.test.ts`, `packages/viz/package.json` (graphology-layout-forceatlas2, ADR-009), `packages/viz/src/index.ts` (its export line)
- **Depends on:** BW-06-03
- **Acceptance:** Main thread never blocks > 50ms during layout; adding ten nodes to the fixture moves no existing node by more than the visual-test threshold; re-layout is a named action that returns its undo, and becomes a command with the command registry (BW-07-04). Plus the Definition of Done.
- **Out of scope:** Manual pinning
- **Estimate:** M

### BW-06-09 · Camera controls (shared)

- **Goal:** Zoom, fit and focus-selection in a corner Toolbar, shared by GraphView and OperationMap.
- **Files touched:** `packages/viz/src/parts/Camera/*`, `packages/viz/src/parts/index.ts` (its export line), `packages/icons/src/{names.ts,sets/lucide.ts}` for the `zoom-in`, `zoom-out`, `fit` and `focus` roles (06-icons, Camera), `packages/viz/package.json` (sigma, ADR-009, whose camera the controls drive)
- **Depends on:** Toolbar (BW-06-C07)
- **Acceptance:** Keyboard reachable; fit frames all nodes. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-06-10 · Graph projection

- **Goal:** Projection for GraphView: global (whole index) and local (depth 1–3 around the selection), honouring filters.
- **Files touched:** `packages/viz/src/projections/graph.ts`, `packages/viz/test/graph.test.ts`, `packages/viz/src/index.ts` (its export line), `packages/case-model/src/graph/query.ts` (exports the query API's edge filter, so the views filter edges as queries do)
- **Depends on:** BW-04-14
- **Acceptance:** Local depth-2 opens within budget; global matches node count of the index minus filtered kinds. Plus the Definition of Done.
- **Out of scope:** Layout (shared worker)
- **Estimate:** S

### BW-06-11 · Graph filter model

- **Goal:** Filters by node kind, edge kind, tier, minimum confidence and time window, saved per view in view state.
- **Files touched:** `packages/viz/src/views/GraphView/{filters.ts,filters.test.ts}`
- **Depends on:** BW-06-10, BW-06-02
- **Acceptance:** Each filter narrows the projection correctly (tests); filter change re-renders within budget. Plus the Definition of Done.
- **Out of scope:** Saved queries (M11)
- **Estimate:** S

### BW-06-12 · Colour groups

- **Goal:** Obsidian-style groups: an ordered list of `{query, colour token}` rules; first match colours the node; legend lists them.
- **Files touched:** `packages/viz/src/views/GraphView/{groups.ts,groups.test.ts}`
- **Depends on:** BW-06-11
- **Acceptance:** Rule order respected; colours only from `--viz-group-*` tokens; groups persist with the view. Plus the Definition of Done.
- **Out of scope:** Free colour pickers
- **Estimate:** S

### BW-06-13 · One index, two views

- **Goal:** OperationMap and GraphView read the same index and selection store; selecting a wallet in either highlights it in both, and in popouts.
- **Files touched:** `packages/viz/test/graph-map-sync.test.tsx`
- **Depends on:** GraphView (BW-06-C14), BW-06-05
- **Acceptance:** Contract harness passes for GraphView; once OperationMap lands (M6) it joins the same test. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** XS

### BW-06-14 · Graph View perf harness

- **Goal:** Measure GraphView in a browser in CI: the global view at 20k nodes / 60k edges (open, pan and zoom, idle), the local view's open time two rings out, and a filter change.
- **Files touched:** `apps/web/e2e/perf/**` (the graph spec, what the harnesses share, and their README), `apps/web/src/perf/**` (the page that mounts a view on a case cut from the launch desk), `apps/web/{perf.html,vite.config.ts,playwright.perf.config.ts,package.json,tsconfig.json}`, `.github/workflows/perf.yml`
- **Depends on:** GraphView (BW-06-C14), BW-04-16
- **Acceptance:** The numbers are posted as an artifact and in the run's summary; a pull request measures its base branch first, on the same runner, and a metric more than 10% (and 1ms) slower fails: the times to first paint and each frame's main-thread work everywhere, and frame times on a GPU only, since in software a frame lasts as long as the rasteriser takes; idle paints nothing. The 08-guardrails budgets are held with `PERF_BUDGETS=1` on a machine that draws on its GPU: CI's runners draw in software, where no frame budget can hold, so CI gates regressions and the README records where the view stands against each budget. Plus the Definition of Done.
- **Out of scope:** Bringing the view within its budgets (BW-06-24, BW-06-25)
- **Estimate:** S

### BW-06-15 · Replay engine

- **Goal:** Time cursor drives visible edges; reduced motion shows order without particles.
- **Files touched:** `packages/viz/src/views/OperationMap/{replay.ts,replay.test.ts}`
- **Depends on:** Scrubber (BW-06-C15)
- **Acceptance:** Seek to any time in < 16ms on the 5k fixture. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** M

### BW-06-16 · Map perf harness

- **Goal:** CI job measuring p95 frame time, idle paints and open time on the whole launch desk (about 1,800 wallets and 76,000 links, past the 5,000 / 20,000 the budgets name), and benchmarks of the viz projections' budgets (operation and timeline build and update, local graph open) under the same 10% gate as the index benchmarks. Unit tests check what the projections hold; the benchmarks check how fast.
- **Files touched:** `apps/web/e2e/perf/**` (the map spec and the README), `apps/web/src/perf/**`, `.github/workflows/perf.yml`, `packages/viz/bench/**`, `packages/case-model/bench/**` (the gate both suites share), `packages/viz/package.json` (its bench script)
- **Depends on:** OperationMap (BW-06-C16), BW-06-14
- **Acceptance:** Numbers posted as a PR comment-free artifact; > 10% regression fails; the frame-time run includes the map playing its clock across the whole launch desk; budgets are held as in BW-06-14. Plus the Definition of Done.
- **Out of scope:** Bringing the view within its budgets (BW-06-25)
- **Estimate:** M

BW-06-17 to BW-06-19 were amended on 2026-12-22, when M6's last tickets started: there is no Sankey until M21, no KYLIE fixture until Storm approves the public subset (BW-05-09) and no Inspector until M9; the map's layers are its own four; and the whole launch desk (24,500 nodes, 122,000 edges) is past GraphView's budget, so the app opens the desk's own wallets and the perf harnesses take the whole desk.

### BW-06-17 · Brush to time window

- **Goal:** Brushing the timeline writes the shared timeWindow; FilterChip shows it.
- **Files touched:** `packages/viz/src/views/TimelineView/{brush.ts,brush.test.ts,TimelineView.tsx}`, `packages/viz/test/brush-sync.test.tsx`
- **Depends on:** TimelineView (BW-06-C18)
- **Acceptance:** The brush's rules (a press that moves less than the click threshold moves the clock; a drag in either direction gives an ordered window inside the case) live in `brush.ts` and are tested there; with the timeline and the map on one store, a brush filters the map live and clearing restores it, and the graph filters the same way (test). The Sankey filters through the same store when it lands (M21). Plus the Definition of Done.
- **Out of scope:** Brushing by keyboard
- **Estimate:** S

### BW-06-18 · Spatial continuity test

- **Goal:** Prove the graph views keep the analyst's mental map, with the replay as the visual control: positions survive time, layer and filter changes, selection stays consistent across views, an explicit re-layout is distinguishable, and proximity is never read as a relationship.
- **Files touched:** `apps/web/e2e/continuity.spec.ts`, `packages/viz/test/continuity/**`
- **Depends on:** GraphView (BW-06-C14), OperationMap (BW-06-C16), TimelineView (BW-06-C18), BW-06-06, BW-06-08, BW-06-19, BW-04-06
- **Acceptance:** On the app's sample case (BW-06-19): scrubbing the timeline forward and back and toggling each of the map's layers (Funds, Fee payers, Signers, Co-signers) keeps every unchanged entity within the visual-test threshold of its position; selecting an entity never recentres the camera; graph, map and timeline show the same selection throughout; re-layout is the only action that moves unchanged nodes, and it is named and returns its undo; no view or tooltip presents proximity or clustering as a finding. On the worst-case fixture, opening a wallet's neighbourhood a ring deeper moves no entity already drawn. Plus the Definition of Done.
- **Out of scope:** Choosing a different renderer; new layout algorithms; the Inspector (M9); the KYLIE subset, which joins once Storm approves it (BW-05-09); re-layout as an undoable command (BW-07-04)
- **Estimate:** S

### BW-06-19 · Views in the Workspace

- **Goal:** The web app opens a case and shows GraphView, OperationMap and TimelineView in the default arrangement's graph, map and timeline slots, registered through the views registry and reading one index and one selection store. Until a folder can be opened (Explorer in M7, FolderSource in M16), the app opens a sample case: the launch desk's own wallets, every note of the desk and the transfers between the wallets they name (about 20,000 of its 99,000 transfers; the whole desk is the perf harnesses', BW-06-14 and BW-06-16). A worker generates and indexes it and sends the main thread a snapshot of the index, so the page never blocks while the case loads.
- **Files touched:** `apps/web/src/{App.tsx,App.test.tsx,main.tsx,case.ts,case.worker.ts,views.tsx}`, `apps/web/{package.json,vite.config.ts,tsconfig.json}`, `apps/web/e2e/{views,frame,mobile,theme-picker,workspace}.spec.ts`, `apps/web/e2e/{frame,theme-picker}.spec.ts-snapshots/**`, `packages/shell/src/{Frame.tsx,index.ts}`, `packages/shell/src/layout/default-arrangement.ts`, `packages/shell/src/chrome/Workspace/index.tsx`, `packages/case-model/src/graph/snapshot.ts`, `packages/case-model/test/snapshot.test.ts`, `packages/case-model/src/index.ts` (its export line)
- **Depends on:** BW-06-01, BW-06-02, BW-06-05, GraphView (BW-06-C14), OperationMap (BW-06-C16), TimelineView (BW-06-C18)
- **Acceptance:** The app opens with the three views showing the sample case; selecting a wallet in one highlights it in the other two (e2e); the graph, map and timeline placeholders are gone, and the other placeholders stay until their milestones; the e2e specs that used the map placeholder use the Explorer placeholder or the map itself, and the frame and theme-picker screenshots mask the three views, whose looks are the workshop's. Plus the Definition of Done.
- **Out of scope:** Opening a folder (M7, M16); the Inspector (M9)
- **Estimate:** M

BW-06-20 to BW-06-22 come from Storm's review of OperationMap on 2026-12-22: one clock for the map and the timeline, one place for the sigma plumbing the two graph views share, and a colour for each role.

### BW-06-20 · Shared replay clock

- **Goal:** The replay's cursor lives in the selection store beside the time window, so the map's clock and the timeline's head are one clock: playing or stepping the map moves the timeline's head, and a click on the timeline moves the map's clock (09-visualization, the replay's dock).
- **Files touched:** `packages/viz/src/store/selection.ts`, `packages/viz/test/selection.test.ts`, `packages/viz/src/views/OperationMap/{OperationMap.tsx,OperationMap.test.tsx,OperationMap.stories.tsx,README.md}`
- **Depends on:** BW-06-05, OperationMap (BW-06-C16)
- **Acceptance:** The cursor is null, the whole case, until something moves it, and a new case resets it; OperationMap reads and writes it through the store and keeps no clock in its view state; two views mounted on one store show the same cursor (test). Plus the Definition of Done.
- **Out of scope:** Playing from the timeline: Play stays in the map's dock
- **Estimate:** S

### BW-06-21 · Sigma stage (shared)

- **Goal:** The sigma plumbing GraphView and OperationMap share, in one part: starting sigma once the graph has nodes and the label font has loaded, keeping the graphology graph in step without restarting sigma, restyling in place, the pointer events that read and write the selection, the keyboard cursor between nodes, and the camera actions. Each view keeps only what it draws.
- **Files touched:** `packages/viz/src/parts/SigmaStage/{useSigmaStage.ts,keyboard.ts,SigmaStage.test.tsx,index.ts,README.md}`, `packages/viz/src/parts/index.ts` (its export line), `packages/viz/src/views/GraphView/GraphView.tsx`, `packages/viz/src/views/OperationMap/OperationMap.tsx`
- **Depends on:** GraphView (BW-06-C14), OperationMap (BW-06-C16), BW-06-09
- **Acceptance:** Neither view starts sigma, listens to it or moves the keyboard cursor itself; both views' unit tests and visual snapshots pass unchanged; the part's own tests cover the font wait, the in-place sync, the restyle, the pointer events and the keyboard cursor. Plus the Definition of Done.
- **Out of scope:** Changing either view's look or behaviour
- **Estimate:** M

### BW-06-22 · Role colours

- **Goal:** Each role a wallet plays for another gets its own colour: three role tokens in 04's Map and graph table (`--role-payer`, `--role-signer`, `--role-cosigner`), a `role` group in the sigma skin that reads them, and OperationMap drawing each role's links in its colour with the legend naming them. The categorical chart tokens can't serve: in Rugburn Light `--viz-cat-3` and `--viz-cat-5` sit beside the observed and derived tier colours.
- **Files touched:** `packages/tokens/src/color.ts`, `packages/tokens/test/__snapshots__/tokens.test.ts.snap`, `packages/themes/src/themes/{burn-dark,rugburn-dark,rugburn-light}.json`, `packages/themes/src/skins/sigma.ts`, `packages/themes/test/sigma-skin.test.ts`, `packages/viz/src/views/OperationMap/{OperationMap.tsx,OperationMap.test.tsx,README.md}`
- **Depends on:** BW-06-07, OperationMap (BW-06-C16)
- **Acceptance:** Every built-in theme sets the three role tokens to 04's values and passes 04's contrast rule for them; in every theme the role colours differ by at least 20 (CIEDE2000) from each other, the tier colours, the ember and the map's node and edge colours (test); the map's role links and legend use them; theme coverage passes. Plus the Definition of Done.
- **Out of scope:** Other new tokens; role colours in GraphView
- **Estimate:** S

BW-06-23 comes from opening the three views in the app on 2026-12-22, when every key press on the map took seconds.

### BW-06-23 · Restyle in place

- **Goal:** A new look costs the canvases only a re-evaluation of their items, never a rebuild. With the three views in the app (BW-06-19), every hover, selection and theme switch restyled both canvases through sigma's `setStyles`, which re-indexes the whole graph, and every selection re-projected the global graph: on the sample case's global graph (6,752 nodes, 27,289 links) a key press took 2s in software WebGL and 300 to 600ms on a laptop GPU, and a theme switch up to 2.4s. The stage installs one live styles declaration and restyles through sigma's graph state; `syncGraph` leaves unchanged items alone; the global graph no longer depends on the selection; and a view behind its tab, which the Workspace now tells it (`visible` in ViewProps), holds its restyles until it is shown.
- **Files touched:** `packages/viz/src/parts/SigmaStage/{useSigmaStage.ts,SigmaStage.test.tsx,README.md}`, `packages/viz/src/views/GraphView/{GraphView.tsx,GraphView.test.tsx,README.md}`, `packages/viz/src/views/OperationMap/{OperationMap.tsx,OperationMap.test.tsx,README.md}`, `packages/viz/test/{brush-sync,graph-map-sync}.test.tsx`, `packages/shell/src/registries/views.ts`, `packages/shell/src/chrome/Workspace/index.tsx`, `packages/shell/test/views-registry.test.ts`, `apps/web/src/{views.tsx,App.test.tsx}`
- **Depends on:** BW-06-19, BW-06-21
- **Acceptance:** A new look calls `setStyles` only when its keys or bindings change, and otherwise re-evaluates the items in place (test); a scene whose attributes didn't change leaves the graph untouched (test); selecting in the global graph doesn't re-project it (test); a hidden view restyles when it is shown, not before (test); ViewProps carries `visible`, true while the view's tab is in front; a theme switch on the app stays under 100ms with the map in front (the frame e2e). Plus the Definition of Done.
- **Out of scope:** Re-evaluating only the items a hover or a selection changes (per-item dirty tracking), which the GraphView perf harness measures first (BW-06-14)
- **Estimate:** S

BW-06-24 and BW-06-25 come from the perf harnesses' first runs on 2026-12-22: both views miss their 08-guardrails budgets at the sizes the budgets name, by far.

### BW-06-24 · One pass for a big scene change

- **Goal:** A scene change that replaces most of what a view draws (the global graph giving way to a local one) reaches sigma in one pass instead of item by item. sigma redoes each added or dropped item as it happens, and re-adds a dropped edge's siblings: on the GraphView perf harness the local view two rings out took 3s to open. The stage pins the extent sigma framed the graph with, lets go of the graph while the change is applied, and takes it back, so sigma draws the result once and nothing moves on screen.
- **Files touched:** `packages/viz/src/parts/SigmaStage/{useSigmaStage.ts,index.ts,SigmaStage.test.tsx,README.md}`, `packages/viz/test/continuity/continuity.test.tsx` (its stand-in for sigma)
- **Depends on:** BW-06-14, BW-06-21
- **Acceptance:** A change of at least 2,000 items that is larger than what stays goes in one pass, and smaller ones stay item by item (test); the extent is pinned before sigma lets go of the graph and the same graph comes back (test); the local view two rings out opens over ten times faster on the GraphView perf harness. Plus the Definition of Done.
- **Out of scope:** The styles (BW-06-25)
- **Estimate:** S

### BW-06-25 · Styles from attributes and item state

- **Goal:** A pan, a zoom, a hover, a selection or a clock tick redoes only the items it touches. Both views style sigma with functions, which sigma has to treat as reading its graph state; the start and end of each pan or zoom, a hover and a clock tick all change that state, so sigma re-evaluates every node and edge: some 80,000 at the budgets' sizes, 230 to 380ms a frame on a laptop GPU (BW-06-14, BW-06-16). Each item's look moves into its attributes and sigma's item state, declared with attribute bindings and state rules, so the styles stop depending on the graph's state and a change marks only its own items.
- **Files touched:** `packages/viz/src/parts/SigmaStage/**`, `packages/viz/src/views/GraphView/{GraphView.tsx,GraphView.test.tsx,README.md}`, `packages/viz/src/views/OperationMap/{OperationMap.tsx,OperationMap.test.tsx,README.md}`, `packages/viz/test/**`, `apps/web/src/perf/main.tsx` and `apps/web/e2e/perf/**` (the theme-switch measurement)
- **Depends on:** BW-06-14, BW-06-16, BW-06-23, BW-06-24
- **Acceptance:** With `PERF_BUDGETS=1` on a GPU, both views meet 08-guardrails' pan and zoom budget at the sizes the harnesses use, and GraphView opens the local view within 100ms; the harnesses time a theme switch with each view in front, and their README records every number, met or not; the views' workshop screenshots don't change. Plus the Definition of Done.
- **Out of scope:** Another renderer; layout; the map's open, replay and theme-switch budgets (BW-06-28, whose canvas replaces this one); the graph's filter and theme switch at 20k nodes / 60k edges (BW-06-29)
- **Estimate:** M

BW-06-26 to BW-06-28 port the replay's map (ADR-044), after Storm rejected the force-layout map on 2026-12-22. BW-06-29 holds what BW-06-25 measured and didn't fix.

### BW-06-26 · One elastic clock

- **Goal:** The replay's elastic clock: each step between two distinct moments of the case gets room by the log of its length in the case's own beat, so a burst of seconds opens up and a wait of days folds into a marked break. The case clock, the timeline and Play all run on it. Today's clock is linear, so on a case with a three-day wait nearly every flow lands in a sliver of it.
- **Files touched:** `packages/viz/src/projections/clock.ts`, `packages/viz/test/clock.test.ts`, `packages/viz/src/index.ts` (its export line), `packages/viz/src/parts/Scrubber/**`, `packages/viz/src/parts/VizAxis/**`, `packages/viz/src/views/TimelineView/**`, `packages/viz/src/views/OperationMap/{OperationMap.tsx,OperationMap.test.tsx,README.md}`, `packages/viz/test/**`, `docs/intake/replay-case-map.md`
- **Depends on:** BW-06-04, BW-06-17, BW-06-20
- **Acceptance:** Time to place and back is monotonic, and exact at every moment of the case (test); a wait over 30 minutes that is also long for the case is a break, labelled with its length and drawn on the clock and the timeline, and a case that trades steadily has none (test); equal times and a case with one moment work (test); Play crosses a break faster than the rest of the clock; brushing across a break gives the real times at its ends (test). Plus the Definition of Done.
- **Out of scope:** Posts and other off-chain events on the axis (they need an evidence kind)
- **Estimate:** M

### BW-06-27 · The case map's columns and jobs

- **Goal:** The layout of ADR-044 as pure functions: a wallet's column is the steps its first dated funds took from money already in the case, its row comes from the replay's barycentre sweeps and swaps, crowds group into capsules and their links into ribbons, and each wallet gets a job from its links with the rule that gave it.
- **Files touched:** `packages/viz/src/views/OperationMap/{columns.ts,columns.test.ts,scene.ts,scene.test.ts,jobs.ts,jobs.test.ts}`, `packages/viz/bench/**`
- **Depends on:** BW-06-03, BW-06-26
- **Acceptance:** The same case gives the same layout, whatever order its files load in (test); a wallet never stands left of the wallet that first funded it (test); cycles, undated funds and wallets with no funds are placed, and none is dropped (test); kept positions stay where they are when wallets are added (test); every job carries its rule in words and `unknown` is used when no rule fits (test); the launch desk lays out within 200ms on the main thread (bench). Plus the Definition of Done.
- **Out of scope:** Drawing; an analyst's override of a job
- **Estimate:** M

### BW-06-28 · The case map on the replay's canvas

- **Goal:** OperationMap draws BW-06-27's scene with the renderer ported from the replay: single wallets and links close up, capsules and ribbons further out, cross-faded by zoom; ghosts, comets, rings and labels as the replay has them. It keeps the shared selection, the clock, the layers, the camera controls and the keyboard, and it is the tab a case opens on.
- **Files touched:** `packages/viz/src/views/OperationMap/**`, `packages/viz/src/parts/Camera/**`, `packages/viz/test/**`, `packages/themes/src/skins/sigma.ts`, `packages/themes/test/sigma-skin.test.ts`, `apps/web/src/{views.tsx,App.test.tsx}`, `apps/web/src/perf/**`, `apps/web/e2e/**`, `apps/workshop/vitest.config.ts` (a test limit above the stories' own wait)
- **Depends on:** BW-06-27, BW-06-25
- **Acceptance:** With `PERF_BUDGETS=1` on a GPU the whole launch desk meets 08-guardrails' map budgets: open, pan and zoom, replay, idle and theme switch; the clock, a layer and a filter move nothing (BW-06-18's test still passes); a wallet's tooltip gives its job and rule; reduced motion shows order without particles; a capsule opens by zooming to it, by pointer and by keyboard; the workshop screenshots are new and Storm approves them; read by eye on the launch desk and on the pinned replay's KYLIE case, locally only. Plus the Definition of Done.
- **Out of scope:** Pinning wallets; the campaign and proof views; a drainer case, which has no fixture yet
- **Estimate:** L

### BW-06-29 · The graph's filter and theme switch at full size

- **Goal:** At 20k nodes / 60k edges a filter change takes 106 to 255ms and a theme switch 476ms, against 100ms each: sigma drops and adds items one at a time, and re-evaluates every item when colours change (BW-06-25).
- **Files touched:** `packages/viz/src/parts/SigmaStage/**`, `packages/viz/src/views/GraphView/**`, `packages/viz/test/**`, `apps/web/e2e/perf/**`
- **Depends on:** BW-06-25
- **Acceptance:** With `PERF_BUDGETS=1` on a GPU both stay under 100ms at that size, or a smaller size is agreed and written into 08-guardrails; the workshop screenshots don't change. Plus the Definition of Done.
- **Out of scope:** Another renderer; what the graph shows
- **Estimate:** M

BW-06-30, BW-06-C19 and BW-06-31 add the proof view, the next of the five sketches Storm compared (ADR-044), asked for on 2026-12-22. The replay has no counterpart: its hypotheses pane is a plain list.

### BW-06-30 · Proof projection

- **Goal:** What a hypothesis or a claim rests on, read from the index: the evidence for it and against it, once each however many files state the link, grouped by tier; the receipts under each piece of evidence; and what is missing. An observation's receipts are the ones the claims in its own notes cite. A piece of evidence is `backed` when its reading was checked and every receipt it cites is in the case, `unchecked` when the case doesn't say it was checked, and a `gap` when a receipt is missing or none is cited.
- **Files touched:** `packages/viz/src/projections/proof.ts`, `packages/viz/test/proof.test.ts`, `packages/viz/src/index.ts` (its export line)
- **Depends on:** BW-06-10, BW-04-15
- **Acceptance:** On the launch desk every hypothesis and claim is listed once, and an observation linked by two files counts once (test); every citation that points at nothing shows as a gap (test); evidence for and against never share a list, and neither do tiers (test); an observation defined in two notes takes the claims of both (test); nothing is called verified: `burn verify` results aren't in the index. Plus the Definition of Done.
- **Out of scope:** Drawing; `burn verify` results on receipts (M9)
- **Estimate:** S

### BW-06-31 · The proof view in the app

- **Goal:** ProofView opens as a tab beside the map and the graph, on the open case's index and the shared selection.
- **Files touched:** `packages/shell/src/layout/default-arrangement.ts`, `packages/shell/src/chrome/Workspace/{index.tsx,Workspace.module.css}` (its tab icon, and the box a view fills), `packages/shell/test/**`, `apps/web/src/{views.tsx,case.ts,App.test.tsx}`, `apps/web/e2e/**`, `packages/viz/README.md` (its list of views)
- **Depends on:** ProofView (BW-06-C19), BW-06-19
- **Acceptance:** The app shows a proof tab; a claim picked there is the shared selection, and picking evidence highlights it in the other views (e2e); the map stays the tab a case opens on; no view covers the tabs of its group, as the timeline did (e2e); the sample case keeps every transfer its notes cite, so its proofs show the gaps of the whole desk and no others (test). Plus the Definition of Done.
- **Out of scope:** Opening a note from the proof (M9)
- **Estimate:** S

BW-06-32 is the first ticket of the campaign view (ADR-045), the next of the sketches Storm compared, accepted on 2026-12-22. The replay has no counterpart.

### BW-06-32 · Launch lists in the index

- **Goal:** The graph reads launch lists (ADR-045): each launch is a `token` node and a `launches` edge from the wallet that created it, with its transaction and time, so a view can ask who stands behind each launch. A crew fixture has twelve launches that never reuse a creator, eight of them paid for by one wallet two or three steps upstream, and the ways to get it wrong: a payment after the launch, a service that pays everyone, and a creator with no funding on record.
- **Files touched:** `packages/case-model/src/graph/types.ts`, `packages/case-model/src/graph/README.md`, `packages/case-model/src/graph/extract/{launches,transfers,index}.ts`, `packages/case-model/test/{extract-launches,graph-types,incremental}.test.ts`, `packages/fixtures/scripts/{crew,cli}.ts`, `packages/fixtures/test/{crew,extract-golden}.test.ts`, `packages/fixtures/test/__golden__/**`, `packages/fixtures/{package.json,README.md}`
- **Depends on:** BW-04-11, BW-04-13
- **Acceptance:** The launch desk's 120 tokens are nodes, each with one launch from its creator's wallet (golden test); a list is read at any depth of a file, and every node and edge has its own line and column (test); an item that can't be read is reported, and a word like `unknown` never becomes a creator (test); a launch with no time is undated (test); the same launch in two files is one edge, and the incremental index matches a full build over random edits of launch lists (test); on the crew fixture the backer reaches the crew's launches and no others, by dated funds before each launch (test); the index benchmarks stay within 10%. Plus the Definition of Done.
- **Out of scope:** The crew projection, the campaign view and its tab; token transfers; reading launches in the Rust core
- **Estimate:** M

### BW-06-33 · Crew projection

- **Goal:** Who stands behind each launch, read from the index (ADR-045): every wallet that created or paid towards more than one launch, up to three transfers upstream of the creator. Money only counts when it could have paid for the launch: each transfer is dated, observed, more than zero, and no later than the one it feeds, back from the launch itself. Each mark says how many steps away the wallet is and which transfers say so. A wallet that pays many others in the case is marked as a likely service with its count, never dropped, and a launch that can't be traced says why.
- **Files touched:** `packages/viz/src/projections/crew.ts`, `packages/viz/test/crew.test.ts`, `packages/viz/src/index.ts` (its export line), `packages/viz/bench/{projections.bench.ts,README.md}`, `packages/viz/tsconfig.json` (importing the crew fixture)
- **Depends on:** BW-06-32
- **Acceptance:** On the crew fixture the backer stands behind its eight launches and no others, at the right number of steps, and the service behind its two, marked as a likely service (test); every path is a chain of transfers in the index from the wallet to the creator, in time order and none after the launch (test); a creator paid only after the launch, only by undated transfers or not at all, and a launch with no time, each say so and are told apart (test); a wallet that launched twice itself is found with no transfers (test); derived and hypothesis transfers, zero amounts and tokens other than SOL never make a link (test); on random cases it finds what trying every path finds (test); the same case gives the same result whatever order its files load in (test); the launch desk projects within 200ms (bench). Plus the Definition of Done.
- **Out of scope:** Drawing; the analyst overriding the service mark (CampaignView keeps that in its view state); launch times or transfers the case doesn't hold
- **Estimate:** M

### BW-06-34 · The campaign view in the app

- **Goal:** CampaignView opens as a tab beside the proof, on the open case's index and the shared selection, so the wallets on a mark's path are picked out in the map and the graph.
- **Files touched:** `packages/shell/src/layout/default-arrangement.ts`, `packages/shell/src/chrome/Workspace/index.tsx` (its tab icon), `packages/shell/test/**`, `apps/web/src/{views.tsx,case.ts,App.test.tsx}`, `apps/web/e2e/**`, `apps/workshop/__vis__/linux/packages/viz/src/views/GraphView/` (its filter panel lists the launches BW-06-32 added)
- **Depends on:** CampaignView (BW-06-C20), BW-06-31
- **Acceptance:** The app shows a campaign tab; opening a mark selects its path in the map and the graph (e2e); the reach, the wallets set aside and the open mark survive a closed tab (e2e); the map stays the tab a case opens on; no view covers the tabs of its group (e2e); the sample case brings the desk's launch list, and still has the whole desk's gaps and no others (test). Plus the Definition of Done.
- **Out of scope:** Opening the map tab from a mark; saving what the analyst set aside to the case
- **Estimate:** S

### BW-06-35 · Room for the canvas

- **Goal:** The case takes the window. The title bar, which only said "Burn Workstation", goes until it has working controls to hold (BW-07-10), and the timeline opens as a slim strip under the main views, as tall as its lanes need. Dragging its edge still resizes it.
- **Files touched:** `packages/shell/src/{Frame.tsx,Frame.module.css}`, `packages/shell/src/chrome/TitleBar/*` (removed), `packages/shell/src/chrome/Workspace/index.tsx`, `packages/shell/src/layout/default-arrangement.ts`, `packages/shell/test/**`, `apps/web/src/App.test.tsx`, `apps/web/e2e/**`
- **Depends on:** BW-06-34
- **Acceptance:** The frame has no title bar at any width, and the Workspace starts at the top of the window (e2e); at 1440 by 900 the timeline group opens no taller than 200px, shows every lane and its axis without scrolling, and leaves the main views at least three quarters of the height (e2e); dragging the edge between them makes the timeline taller (e2e); the side groups and the tabs stay as they were. Plus the Definition of Done.
- **Out of scope:** The title bar's controls (BW-07-10); remembering a dragged size between visits
- **Estimate:** S

BW-06-36 to BW-06-40 come from Storm's review of the build on 2026-12-23: the map and the graph had no pattern from a distance, the ember had no supporting colours, the timeline took too much room and an empty rail stood at the left.

### BW-06-36 · A colour for each job

- **Goal:** Each job a wallet does on the map gets its own colour: five job tokens in 04's Map and graph table (`--job-money-in`, `--job-pays-out`, `--job-passes-on`, `--job-collects`, `--job-end-of-trail`) and a `job` group in the sigma skin that reads them. Money on the move is the ember, and the jobs support it: green where money comes in, the ember and its tint where it moves on, purple where it gathers or stops.
- **Files touched:** `packages/tokens/src/color.ts`, `packages/tokens/test/**`, `packages/themes/src/themes/*.json`, `packages/themes/src/skins/sigma.ts`, `packages/themes/test/**`
- **Depends on:** BW-06-22
- **Acceptance:** Every theme sets the five; each is 3:1 or better on `surface-2` (the contrast test); in every theme they stand apart from each other, from the roles, from the hypothesis colour and, all but passing on, from the ember (test, CIEDE2000). Plus the Definition of Done.
- **Out of scope:** Drawing with them (BW-06-37, BW-06-39); an analyst choosing the colours
- **Estimate:** S

### BW-06-37 · A map that reads from across the room

- **Goal:** Zoomed out, the operation map shows the shape of the case: money in the ember, marks and crowds in the colour of their job, wallets sized by how many others they deal with, and only the names that matter at that distance. The rest of the names come with zoom. The toolbar offers only the layers the case has, and the key opens from a button instead of standing over the map. The analyst can drag a wallet, the picked wallets or a whole crowd, and it stays where it was put.
- **Files touched:** `packages/viz/src/views/OperationMap/**`, `packages/viz/src/projections/{jobs.ts,jobs.test.ts}` (moved from the map, since the graph uses them too), `packages/viz/bench/projections.bench.ts`, `packages/viz/test/**`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-36, BW-06-28
- **Acceptance:** Observed money is the ember, a mark or a crowd has its job's colour, and an unknown job stays neutral; a drag moves what it holds and nothing else, and Re-layout puts it back (test); a wallet with more partners is never drawn smaller than one with fewer; the furthest view names a few wallets and closer views name more; a layer without links has no toggle, and a case with one layer has no toggles; the key opens and closes by pointer and keyboard (tests); 08-guardrails' map budgets still hold (perf harness). Plus the Definition of Done.
- **Out of scope:** New layouts; saved picture export; an analyst overriding a job
- **Estimate:** M

### BW-06-38 · The graph's shape

- **Goal:** The knowledge graph opens as clusters with clear hubs. A case with no saved places gets the full layout, tuned to separate clusters; nodes are sized by their links; each wallet has the colour of its job, as on the map, money is the ember and other links stay neutral; the key opens from a button. Past 4,000 links the graph draws and lays out its backbone, each node beside the hub it belongs to, until a node is hovered or picked. The analyst can drag nodes: a hub takes the nodes that hang from it alone, and a selection moves together.
- **Files touched:** `packages/viz/src/views/GraphView/**`, `packages/viz/src/parts/SigmaStage/**`, `packages/viz/src/layout/{layout.worker.ts,rosettes.ts}`, `packages/viz/test/**`, `apps/web/e2e/perf/**`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-29
- **Acceptance:** A first open and Re-layout give the same places, wider than tall (test); once places exist, only the analyst's drag and Re-layout move them (tests; BW-06-18's still passes); the graph fits its panel when the panel changes size (test); node sizes hold on screen whatever the layout's width; derived and hypothesis links keep their tier's colour and dash (test); hover lights a node in its own colour, and a wallet has its job's (tests); a dense graph says that it draws key links only, and hovering a node draws all of its own (test); 08-guardrails' graph budgets still hold, with the pan measured from empty canvas since a drag on a node moves it (perf harness). Plus the Definition of Done.
- **Out of scope:** New graph libraries; code from the tools studied (Graphistry, Obsidian, Gephi Lite gave ideas only, ADR-030); community detection
- **Estimate:** M

### BW-06-39 · A timeline that opens small and grows

- **Goal:** The timeline opens as a strip to move the clock by. Its group has two buttons: Expand, which makes room for the lanes and one lane for each of the busiest wallets, and Full screen, which every group of the grid has. Each has its way back.
- **Files touched:** `packages/viz/src/views/TimelineView/**`, `packages/shell/src/chrome/Workspace/**`, `packages/shell/src/layout/default-arrangement.ts`, `packages/shell/test/**`, `apps/web/e2e/**`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-35, BW-06-36
- **Acceptance:** At 1440 by 900 the timeline group opens no taller than 110px with nothing cut off, and the main views keep at least 84% of the height (e2e); Expand shows the wallets' lanes, received above the line and sent below, and a click on one selects it (test, e2e); Full screen fills the Workspace, side groups included, and leaving it brings back only what it hid (e2e); Shrink returns to the strip's height (e2e). Plus the Definition of Done.
- **Out of scope:** The maximise command and Esc (BW-07-14); remembering the size between visits; choosing which wallets have lanes
- **Estimate:** M

### BW-06-40 · No empty rail

- **Goal:** The ActivityBar has had nothing in it since M2 and reads as a gap at the left. It goes until it has items to hold, and BW-07-13 brings it back with them.
- **Files touched:** `packages/shell/src/{Frame.tsx,Frame.module.css}`, `packages/shell/src/chrome/ActivityBar/*` (removed), `apps/web/src/App.test.tsx`, `apps/web/e2e/**`
- **Depends on:** BW-06-35
- **Acceptance:** The Workspace starts at the left edge of the window at every width, and on mobile it fills the window (e2e). Plus the Definition of Done.
- **Out of scope:** The bar's items (BW-07-C13)
- **Estimate:** XS

### BW-06-41 · A graph that gives when it is pulled

- **Goal:** Dragging a node in the graph moves what is linked to it, as in Obsidian: links are springs, what hangs from the node alone follows it in the shape it had, the rest bends and leans back, and nodes in the way are pushed aside. It settles when the node is dropped. Links that are not money take the colour of the job of the wallet they are about: green for money in, purple where it gathers or stops.
- **Files touched:** `packages/viz/src/parts/SigmaStage/**`, `packages/viz/src/views/GraphView/**`, `apps/web/e2e/perf/**`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-38
- **Acceptance:** Nothing moves until a node is dragged, and the same drag gives the same places (tests); a hub carries its burst in its shape, and a node with more than 400 links stays (tests); the places are kept when it settles, and Re-layout ends the settling (tests); under reduced motion what follows arrives at once (test); a link between wallets of two such jobs, or of none, stays neutral, and orange stays money alone (test); 08-guardrails graph budgets still hold (perf harness). Plus the Definition of Done.
- **Out of scope:** Motion when nothing is dragged; springs on the case map, whose columns mean steps; a physics library
- **Estimate:** S

BW-06-42 to BW-06-44 come from Storm's review on 2026-12-23: the launch desk lagged, while every budget passed.

### BW-06-42 · Links and ticks that cost what they show

- **Goal:** The graph and the timeline keep up on the launch desk. sigma gives every link the vertices of the most detailed shape registered, so the loop for a link from a node to itself made each straight link 66 vertices, and a frame took the GPU about 100ms. A loop is now cut into short straight pieces, so only a loop pays for its curve. The timeline marks the hovered wallet's transfers as one path, not an element each.
- **Files touched:** `packages/viz/src/parts/SigmaStage/**`, `packages/viz/src/views/GraphView/**`, `packages/viz/src/views/TimelineView/**`, `packages/viz/test/**` (sigma's stand-ins take the new shape), `apps/workshop/__vis__/**`
- **Depends on:** BW-06-41
- **Acceptance:** Every link shape is one segment (test); a loop looks as sigma's own did, its dashes run on over the pieces, and several on one node lie round each other (tests, story); the timeline draws one element for a selection of any size, with at most a tick per half pixel (test); on the launch desk no press, hover or drag in the graph stops the page for over 500ms on battery, where it was 3.7s; a hub's links light up a slice a frame, so no frame marks more than 2,000 (test); a pan or drag ends in one draw, and a graph behind another tab starts once the pointer rests or its tab shows (tests). Plus the Definition of Done.
- **Out of scope:** The case map's links (BW-06-44); the first compile of sigma's shaders
- **Estimate:** S

### BW-06-43 · Budgets that wait for the GPU

- **Goal:** The perf harnesses time a frame until the GPU has finished it. They timed how often the page was asked for a frame, and Chromium goes on asking while the GPU falls behind, so the graph passed at 16.8ms while it drew at about 10 frames a second. They also cover what they missed: hovering, pressing, the longest single freeze, and the desk as the app opens it.
- **Files touched:** `apps/web/e2e/perf/**`, `apps/web/src/perf/**`, `apps/web/playwright.perf.config.ts`, `.github/workflows/perf.yml`, `docs/08-guardrails.md`
- **Depends on:** BW-06-42
- **Acceptance:** The harness fails on the commit before BW-06-42 and passes after it (shown in the PR); it reports each step's finished frame time and its longest freeze; the app's own desk case is hovered, pressed, dragged and zoomed in both views, and played in the map; a pull request fails on a number only when it is slower by more than a frame, or 4ms of work, since one commit differs from itself by that; the README's numbers are measured again and say how; 08-guardrails names the longest freeze allowed. Plus the Definition of Done.
- **Out of scope:** A GPU runner for CI
- **Estimate:** S

### BW-06-44 · The case map's links on the GPU

- **Goal:** The case map draws its links in WebGL, on a canvas under the one that keeps its wallets, crowds, labels and sparks. As one 2D path, the desk's 2,250 links take hundreds of milliseconds a frame to finish on an integrated GPU.
- **Files touched:** `packages/viz/src/views/OperationMap/**`, `packages/viz/test/map-canvas.ts` (the stand-in canvas has no WebGL), `docs/adr/ADR-044-the-case-map.md`, `docs/09-visualization.md`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-43
- **Acceptance:** The map looks as it did, tier dashes and overlaps included (story images); pan, zoom, hover and Play hold their 08-guardrails budgets on the app's desk case and the whole launch desk, frames finished (perf harness); without WebGL the links draw in 2D (test); a hidden or still map draws nothing (test). Plus the Definition of Done.
- **Out of scope:** The marks and labels; the map's layout; a new library
- **Estimate:** M

BW-06-45 to BW-06-47 come from Storm's review on 2026-12-23, of real cases: the graph was stiff, its nodes didn't form clusters again after a drag, white didn't suit it, and small and large cases looked like different kinds of graph.

### BW-06-45 · One graph at every size

- **Goal:** Storm found the graph stiff, and as if there were two kinds of it: under 2,000 nodes it was one ball of force layout, above that trees. Now every case is laid out one way. Each node hangs from the hub it belongs to, money before paperwork, the bursts are joined by bridges, and one set of forces, Burn's own, gives them room.
- **Files touched:** `packages/viz/src/layout/**`, `packages/viz/src/views/GraphView/**`, `packages/viz/package.json` and `pnpm-lock.yaml` (graphology-layout-forceatlas2 goes, ADR-009), `packages/viz/test/**`, `docs/adr/ADR-009-sigma-graphology.md`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-38, BW-06-42
- **Acceptance:** A case of 200 nodes and one of 10,000 are drawn by the same rules (test); a node hangs from the wallet that funds it before one it only signs with, and each linked part of a case is one tree (tests); the largest part stands by itself, its long side across, and what nothing links to in one block under it (test); the same case gives the same picture every time (test); a case of 10,000 nodes is laid out in under 3 seconds, in the worker. Plus the Definition of Done.
- **Out of scope:** Clusters drawn as shapes or named; the case map; a layout the analyst can tune
- **Estimate:** L

### BW-06-46 · Job colours without white

- **Goal:** On the dark themes the colour for a wallet that collects was near white, and the one for a wallet that pays out near enough: a crowd of them outshone the money and blurred. Every job keeps a hue that holds in a two-pixel dot. A transaction has its wallet's colour, and a wallet with money both ways and no single job has the ember.
- **Files touched:** `packages/tokens/src/color.ts`, `packages/themes/src/themes/{burn-dark,rugburn-dark}.json`, `packages/themes/test/**`, `packages/viz/src/views/GraphView/**`, `docs/04-design-tokens.md`, `apps/workshop/__vis__/**`, `apps/web/e2e/**`
- **Depends on:** BW-06-45
- **Acceptance:** No job colour of a dark theme is near white, and each is told from the ones beside it (contrast tests); a transaction has the colour of the wallet it hangs from, and the key says so (test); a wallet with money both ways and no job is in the ember, and the key names it (test); the light theme is unchanged. Plus the Definition of Done.
- **Out of scope:** New tokens; the case map's own marks; colour groups
- **Estimate:** S

### BW-06-47 · A drag the case answers

- **Goal:** Dragging a node runs the layout's own forces on what is near, in place of BW-06-41's springs that leaned back: a burst trails its hub and closes round it, bursts across a bridge lean after it, and what is in the way makes room. On the desk a real hub drag lagged 119ms; it now redraws only what moved, and a hub's lit links in a few calls, not one each.
- **Files touched:** `packages/viz/src/parts/SigmaStage/**`, `packages/viz/src/views/GraphView/**`, `packages/viz/test/**`, `apps/web/e2e/perf/**`, `docs/08-guardrails.md`
- **Depends on:** BW-06-45
- **Acceptance:** Nothing moves until a node is dragged, and the same drag gives the same places (tests); a dragged hub's burst ends round it, a burst across a bridge goes part of the way, and what is a bridge further, or linked to nothing, stays (tests); a node dropped into a crowd gets room (test); under reduced motion what follows arrives at once (test); dragging the busiest hub of the app's desk holds 60ms of lag and 200ms of freeze (perf harness, which fails if no node moved). Plus the Definition of Done.
- **Out of scope:** Motion when nothing is dragged; springs on the case map
- **Estimate:** M

BW-06-48 and BW-06-49 come from Storm's review on 2026-12-24: zoomed out the names tangled and a very large case was a block of orange, and the current along a picked path was grey. Storm tried it as flames the same day, and kept those for the replay and agents.

### BW-06-48 · Names that fit the room

- **Goal:** Zoomed out, long names lay on each other in the graph and on the money in the map. Now a name is written whole where there is room for it, short where there is less, and not at all where it would touch another.
- **Files touched:** `packages/viz/src/parts/SigmaStage/**`, `packages/viz/src/views/{GraphView,OperationMap}/**`, `packages/viz/test/**`, `docs/09-visualization.md`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-47
- **Acceptance:** No name in the graph is written over another, but the one hovered or picked, which is always whole (tests); zoomed out names are few and short, and closer in there are more of them and they are whole (tests); the graph has its names as soon as it is drawn (test); a name on the map takes no more than the space between two columns, and says less before it is left out (test); hover, pan and zoom hold their budgets on the launch desk (perf harness). Plus the Definition of Done.
- **Out of scope:** Turning or bending names; names of links; what a name says
- **Estimate:** S

### BW-06-49 · A calm current, and main flows first

- **Goal:** The current along a picked path is a few seconds of small dots in a clear off-white, `--map-current`, not the grey of the labels. Flames, with a yellow tip as in the Burn mark, are kept for what happens: a replay, and later an agent at work. On every click they were too much. And a very large case has a shape on the map from afar: hundreds of ribbons kept their width as the map shrank, so they closed into one block of orange, and each width cost a pass over the whole canvas, which made zooming jerk. Now the main ways in and out of each block are drawn in full, and the rest as threads behind them.
- **Files touched:** `packages/tokens/{src,test}/**`, `packages/themes/**` (`--ember-tip`, `--map-current`), `packages/viz/src/views/OperationMap/**`, `packages/viz/test/**`, `docs/{04-design-tokens,09-visualization}.md`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-48
- **Acceptance:** The dots on a picked path are `--map-current` in every theme, and nothing on it burns (tests); they are as thin as the replay's, thinner close up than on the ribbons, and fewer the further off (tests); a comet of a replay has the `--ember-tip` and cools to the ember (test); in a case with more than 160 funds ribbons each block's widest way in and widest way out are drawn in full, the rest are threads, and none is left out (tests); the picked path is drawn in full whatever its size (test); such a case takes no more than one canvas pass a whole pixel of width, plus one for the threads (test); a smaller case looks as before (story images). Plus the Definition of Done.
- **Out of scope:** A new layout for large cases; amounts as widths; the graph
- **Estimate:** S

### BW-06-50 · A map with nothing written over it

- **Goal:** The map wrote its counts, and how far a picked wallet's trail runs, in its top left corner all the time. The panes describe the case, so these now wait behind the key's button. Only what the drawing alone would hide stays on the map: transfers with no signature, links with no date, and a trail too long to light.
- **Files touched:** `packages/viz/src/views/OperationMap/**`, `apps/web/e2e/views.spec.ts`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-49
- **Acceptance:** A case with no gaps has no words in the corner, picked or not (test); the counts, the flows by the cursor and the trail's reach open with the key, and close with it (tests); reported transfers, undated links and a trail too long to light are still said without asking (tests); the canvas's own name still gives the counts to a screen reader (test). Plus the Definition of Done.
- **Out of scope:** The graph and the timeline, which keep theirs; the headings over the columns
- **Estimate:** XS

### BW-06-51 · A warmer current

- **Goal:** The dots along a picked path read as too bright and too cold on the ember. On the dark themes `--map-current` leans a little to the ember; how strong the dots are is the map's (BW-06-52).
- **Files touched:** `packages/tokens/src/**`, `packages/themes/src/**`, `docs/04-design-tokens.md`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-49
- **Acceptance:** On both dark themes `--map-current` is its off-white moved 15% to the ember, and the tokens, the themes and docs/04 agree (tests); it keeps 3:1 on the canvas and surface-2 (the generator checks it); the light theme is unchanged. Plus the Definition of Done.
- **Out of scope:** Any other colour
- **Estimate:** XS

### BW-06-52 · A steady current

- **Goal:** Close up the current jerked: the dots ran faster the closer the zoom, and each of their steps drew the whole map again. They keep one pace on screen, on a canvas of their own, and are fainter where many paths are lit.
- **Files touched:** `packages/viz/src/views/OperationMap/**`, `packages/viz/test/**`, `docs/09-visualization.md`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-50, BW-06-51
- **Acceptance:** The dots run no faster on screen the closer the zoom, and a zoom while they run moves none of them along (tests); while only they move, the map is not drawn again (test); a late frame slows them and never makes them jump (test); the more paths are lit, the fainter they are (test); without WebGL they still show over the links, and go when they rest (test); they keep their spacing on screen close up (test). Plus the Definition of Done.
- **Out of scope:** The comets of a replay; the graph's own motion
- **Estimate:** S

### BW-06-53 · A graph with nothing written over it

- **Goal:** The graph's counts wait behind the key's button, as the map's do (BW-06-50). Only what the drawing alone would hide stays on it: transfers with no signature, links it leaves out, what a filter hid for want of a date or a confidence, and more nodes than the limit.
- **Files touched:** `packages/viz/src/views/GraphView/**`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-50
- **Acceptance:** A case with no gaps has no words in the corner (test); the counts open with the key, and close with it (test); each gap is still said without asking (tests); the canvas's own name still gives the counts to a screen reader (test). Plus the Definition of Done.
- **Out of scope:** The timeline, which keeps its line
- **Estimate:** XS

### BW-06-54 · Names you can read

- **Goal:** The names were the weakest part of the map. Each letter had an outline, so lines showed in the gaps between them and looked like dirt; names off a picked path faded to a quarter strength, which on the light theme nobody could read; and some lay on the money. The graph had nothing at all behind its names. Now each stands on one clean plate of the canvas's own colour, and a name is clear or not there.
- **Files touched:** `packages/viz/src/views/{GraphView,OperationMap}/**`, `packages/viz/test/**`, `packages/themes/{src,test}/**`, `docs/09-visualization.md`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-48
- **Acceptance:** Every name and heading on the map stands on a plate of `--surface-0`, in the theme's own colours, and none has an outline (tests); while a path is lit only what is on it is named, in full strength (test); a crowd's name never covers a line on the side its money runs, and a heading is left out where a wallet slides under it (test); in the graph no name covers a dot about as large as its own, but the one hovered or picked (test); words are in the UI font and addresses in mono on the map (test); pan and zoom are no slower on the launch desk (perf harness). Plus the Definition of Done.
- **Out of scope:** What a name says; which names come first; names of links
- **Estimate:** S

BW-06-55 comes from Storm on 2026-12-26: opened up, the timeline was the worst view of the app, too heavy and too green, and was to be thought through again as the timeline of an investigation.

### BW-06-55 · Wallets in time

- **Goal:** Opened up, the timeline was a wall of green and coral ticks that said nothing. Now each of the busiest wallets has one thin line from its first transfer to its last, in the order the wallets appear, with a link from whoever paid it first. What it received stands above the line and what it sent below, as tall as the amount, in grey. The colours of money are for the wallet picked or pointed at. The transfers of the whole case are bars with room between them, in the strip too.
- **Files touched:** `packages/viz/src/views/TimelineView/**`, `packages/viz/test/**`, `apps/web/e2e/**`, `apps/workshop/__vis__/**`, `docs/**`
- **Depends on:** BW-06-39, BW-07-22, BW-12-05
- **Acceptance:** A wallet runs from its first money to its last, and knows who paid it first (tests); the rows are the selected wallets and then the busiest, in the order they appear, and the counts say how many there are in all (tests); amounts of two assets are never set against each other (test); only the wallet picked or pointed at has colour (test); the job by a name is the one the map gives (test); a transfer with no signature is still fainter, dust still takes no colour, and a day is still only a day (tests); a lane with nothing in it isn't there (test); on the launch desk, hovering and picking are no slower than before. Plus the Definition of Done.
- **Out of scope:** Scrolling through every wallet; launches on the timeline
- **Estimate:** M

BW-06-56 comes from Storm on 2026-12-27, who saw that the dots did not run down the middle of their lines.

### BW-06-56 · A current inside its line

- **Goal:** The dots on a picked path looked off the middle of their line. Each was as wide as the line, so it hung over one edge by part of a pixel. Close up, a long steep link was also drawn in too few straight pieces, up to two pixels off the curve its dots run on. Now the line has room for the dots, and is drawn finer the longer it is on screen.
- **Files touched:** `packages/viz/src/views/OperationMap/**`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-44, BW-06-52
- **Acceptance:** A dot is at least half a pixel narrower than its line at every zoom (test); measured on screen at three pixel ratios, no dot is more than a quarter of a pixel off the middle of its line; the map is no slower on the launch desk. Plus the Definition of Done.
- **Out of scope:** The comets of a replay
- **Estimate:** XS

BW-06-57 comes from Storm on 2026-12-27, who could barely see the dots of BW-06-56.

### BW-06-57 · Dots that can be seen

- **Goal:** The dots of a picked path were lost on it: made smaller to fit their line, and in a warm off-white the ember showed through. They have the size they had before, 2.4 pixels, and the grey-white of the labels at full strength.
- **Files touched:** `packages/viz/src/views/OperationMap/**`, `packages/tokens/src/color.ts`, `packages/themes/src/themes/*.json`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-56
- **Acceptance:** A dot close up is 2.4 pixels wide, no wider than its line, and opaque on a path of a few links (tests); it is in the colour of the labels in every theme; many paths at once are dimmer. Plus the Definition of Done.
- **Out of scope:** The comets of a replay
- **Estimate:** XS

BW-06-58 comes from Storm on 2026-12-27: the workstation must not become an orange hub.

### BW-06-58 · A busy node without the glare

- **Goal:** Pointing at a busy wallet in the graph, picking it or dragging it lit every link it has at full strength. Hundreds of payments between the same two wallets lie on one line, so the graph turned into beams of ember. Past 40 links, one is lit for each node the wallet deals with, thinner and at half strength.
- **Files touched:** `packages/viz/src/views/GraphView/**`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-45, BW-06-57
- **Acceptance:** Every node the wallet deals with keeps a lit link, and there is never more than one between the same two; money comes before a plain link, and a proven one first; a wallet of 40 links or fewer looks as it did (tests); the graph is no slower on the launch desk. Plus the Definition of Done.
- **Out of scope:** How strong the ribbons of the map are
- **Estimate:** S

BW-06-59 comes from Storm on 2026-12-29: soften the orange of the busy wallets on the map.

### BW-06-59 · A busy wallet without the glare

- **Goal:** Picked on the map, a wallet with a lot of links lit them all at full strength, and they added up to one block of ember, most of all on the light theme. The list of entities makes such a wallet easy to pick. Past 40 pairs of wallets a lit path softens and narrows, and the more there are the more it does.
- **Files touched:** `packages/viz/src/views/OperationMap/**`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-57, BW-06-58
- **Acceptance:** A path between 40 pairs of wallets or fewer looks as it did, however often they paid; the more there are past that the softer it is, never as faint as what is off the path; no line is narrower than its dots, which stay as they are (tests). Plus the Definition of Done.
- **Out of scope:** The colours; the graph (BW-06-58)
- **Estimate:** XS

BW-06-60 comes from Storm on 2026-12-30: the campaign page is weak and messy.

### BW-06-60 · A campaign reads by wallet

- **Goal:** The campaign view was a long grid of launches against wallets, mostly empty, with its answer spread across it. It becomes one row for each wallet behind more than one launch, with a mark for each launch, first to last, and under the rows the open wallet's launches and the transfers behind the one picked (ADR-045, amended). The projection doesn't change.
- **Files touched:** `packages/viz/src/views/CampaignView/**`, `apps/web/e2e/views.spec.ts`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-C20, BW-06-34
- **Acceptance:** On the crew fixture each mark is at its launch's place and taller the nearer the wallet is; the first wallet is open without anything being picked, so the lower half is never empty; the launches that share nothing are counted by reason and can be opened; a mark that rests on a transfer with no signature is broken; an undated launch is given no time; each list is one Tab stop; the launch desk draws at most 32 wallets and lists 50 launches until asked for more; ember is only on the open wallet (tests and pictures). Plus the Definition of Done.
- **Out of scope:** Buyers, promoters and exits (ADR-045); saving the analyst's word to the case
- **Estimate:** M

BW-06-61 and BW-06-62 come from Storm on 2026-12-30: the campaign page still looks cluttered and its lower half can't be adjusted, and the labels at the top right of the map are still there in some cases.

### BW-06-61 · A campaign that keeps to itself

- **Goal:** The campaign view said more than it was asked. Its line of counts goes: what it leaves out, or can't check, is one line under the rows, there only when it is true. The first rows show and a button brings the rest, the marks are thinner, and the open wallet isn't named twice. The line between the two halves can be dragged.
- **Files touched:** `packages/viz/src/views/CampaignView/**`, `apps/web/e2e/views.spec.ts`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-60
- **Acceptance:** The lower half takes the height it is dragged to, by pointer or by keys, between 15% and 85%, and a double-click gives it back to the rows (tests); the height stays with the view's own state; a crowded case shows 8 wallets until asked for more, and the open one is always among them; what is left out and transfers with no signature are still said without asking (tests); 'Set aside' is offered on the row the pointer or the keyboard is on. Plus the Definition of Done.
- **Out of scope:** The projection, and what the view claims
- **Estimate:** S

### BW-06-62 · The map's link types wait in the key

- **Goal:** A case with more than one type of link wrote them all over the map's top right corner. They move into the key, beside what they switch. Keys 1 to 5 still switch them. The ring that shows the keyboard is on the map or the graph sits one pixel further in, clear of the line between two panes.
- **Files touched:** `packages/viz/src/views/OperationMap/**`, `packages/viz/src/views/GraphView/**`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-50, BW-06-53
- **Acceptance:** No type of link is named on the map until the key is open (test); the key offers those the case has, and none when there is one (tests); the keys switch them with the key closed (test). Plus the Definition of Done.
- **Out of scope:** New types of link
- **Estimate:** XS

BW-06-63 was found on 2026-12-30 while looking at a real case.

### BW-06-63 · A strip that keeps its dates

- **Goal:** In the timeline's slim strip, a case with both observations and public statements gave each a row, and the second one pushed the dates out of sight. There they share one row: a ring and a square already tell them apart.
- **Files touched:** `packages/viz/src/views/TimelineView/**`, `apps/workshop/__vis__/**`
- **Depends on:** BW-06-39
- **Acceptance:** With observations and statements the strip is no taller than its panel, and both stand on one rail (test); opened up, each keeps its own lane. Plus the Definition of Done.
- **Out of scope:** The timeline opened up
- **Estimate:** XS

## Component tickets

### BW-06-C01 · Badge (atom)

- **Goal:** A small count or label.
- **Files touched:** `packages/ui/src/atoms/Badge/{Badge.tsx,Badge.module.css,Badge.test.tsx,Badge.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** XS

### BW-06-C02 · IconButton (atom)

- **Goal:** A square icon-only button. `label` is required and drives the tooltip and aria-label.
- **Files touched:** `packages/ui/src/atoms/IconButton/{IconButton.tsx,IconButton.module.css,IconButton.test.tsx,IconButton.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `apps/workshop/.storybook/vitest.setup.ts` (after a hover capture, the pointer is parked off the story, so the next story isn't captured hovered), `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled, loading plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C03 · TextInput (atom)

- **Goal:** A single-line input.
- **Files touched:** `packages/ui/src/atoms/TextInput/{TextInput.tsx,TextInput.module.css,TextInput.test.tsx,TextInput.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, disabled, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C04 · Timestamp (atom)

- **Goal:** A time value in absolute, relative or clock form, with the zone label shown.
- **Files touched:** `packages/ui/src/atoms/Timestamp/{Timestamp.tsx,Timestamp.module.css,Timestamp.test.tsx,Timestamp.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C05 · Slider (atom)

- **Goal:** Radix slider, single or range, for confidence and time filters. Shows values in Mono.
- **Files touched:** `packages/ui/src/atoms/Slider/{Slider.tsx,Slider.module.css,Slider.test.tsx,Slider.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C06 · SectionHeader (molecule)

- **Goal:** A collapsible header for sidebar and inspector sections, with an action slot. The chevron shows with the pointer or the keyboard, and stays when it is shut.
- **Files touched:** `packages/ui/src/molecules/SectionHeader/{SectionHeader.tsx,SectionHeader.module.css,SectionHeader.test.tsx,SectionHeader.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C07 · Toolbar (molecule)

- **Goal:** A row of IconButtons in groups, with roving focus (arrow keys). Exports Toolbar and ToolbarGroup.
- **Files touched:** `packages/ui/src/molecules/Toolbar/{Toolbar.tsx,Toolbar.module.css,Toolbar.test.tsx,Toolbar.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** IconButton (BW-06-C02), Separator (BW-02-C04); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, focus plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C08 · Legend (molecule)

- **Goal:** A key for colours and line styles in a viz view.
- **Files touched:** `packages/ui/src/molecules/Legend/{Legend.tsx,Legend.module.css,Legend.test.tsx,Legend.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Swatch (BW-03-C01), Text (BW-02-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C09 · FilterGroup (molecule)

- **Goal:** A titled list of checkable values with counts and swatches (node kinds, edge kinds, tiers).
- **Files touched:** `packages/ui/src/molecules/FilterGroup/{FilterGroup.tsx,FilterGroup.module.css,FilterGroup.test.tsx,FilterGroup.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Swatch (BW-03-C01), Text (BW-02-C02), Badge (BW-06-C01); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, disabled, empty plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C10 · ColorGroupRow (molecule)

- **Goal:** One colour-group rule: query text, swatch from the group palette, move up/down, delete.
- **Files touched:** `packages/ui/src/molecules/ColorGroupRow/{ColorGroupRow.tsx,ColorGroupRow.module.css,ColorGroupRow.test.tsx,ColorGroupRow.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/icons/src/{names.ts,sets/lucide.ts}` for the `move-up` and `move-down` roles (06-icons, Ordering), `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** TextInput (BW-06-C03), Swatch (BW-03-C01), IconButton (BW-06-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C11 · FilterChip (molecule)

- **Goal:** A removable filter: time window, entity or tag.
- **Files touched:** `packages/ui/src/molecules/FilterChip/{FilterChip.tsx,FilterChip.module.css,FilterChip.test.tsx,FilterChip.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Text (BW-02-C02), IconButton (BW-06-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C12 · FilterPanel (organism)

- **Goal:** Generic filter stack: FilterGroups, Sliders and colour-group rules, with reset.
- **Files touched:** `packages/ui/src/organisms/FilterPanel/{FilterPanel.tsx,FilterPanel.module.css,FilterPanel.test.tsx,FilterPanel.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** FilterGroup (BW-06-C09), ColorGroupRow (BW-06-C10), SectionHeader (BW-06-C06); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M

### BW-06-C13 · VizTooltip (viz)

- **Goal:** The hover readout for every chart: same layout everywhere.
- **Files touched:** `packages/viz/src/parts/VizTooltip/{VizTooltip.tsx,VizTooltip.module.css,VizTooltip.test.tsx,VizTooltip.stories.tsx,index.ts,README.md}`, export line in `packages/viz/src/parts/index.ts`, `packages/viz/package.json` for the dev dependencies the scaffolded test and stories import (`@testing-library/jest-dom`, `@storybook/react-vite`, at `ui`'s versions), and otherwise only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C14 · GraphView (viz)

- **Goal:** Obsidian-style knowledge graph over the index: local (depth 1–3 around the selection) or global, with FilterPanel, colour groups and the shared camera.
- **Files touched:** `packages/viz/src/views/GraphView/{GraphView.tsx,GraphView.module.css,GraphView.test.tsx,GraphView.stories.tsx,index.ts,README.md}`, export line in `packages/viz/src/views/index.ts`, `packages/viz/package.json` to depend on `@burn/themes` (the sigma skin, BW-06-07), and otherwise only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** FilterPanel (BW-06-C12), Legend (BW-06-C08), VizTooltip (BW-06-C13), Camera controls (BW-06-09), BW-06-07, BW-06-08, BW-06-10, BW-06-11, BW-06-12; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M

### BW-06-C15 · Scrubber (viz)

- **Goal:** Time cursor, play/pause and step for replay, bound to the shared time window.
- **Files touched:** `packages/viz/src/parts/Scrubber/{Scrubber.tsx,Scrubber.module.css,Scrubber.test.tsx,Scrubber.stories.tsx,index.ts,README.md}`, export line in `packages/viz/src/parts/index.ts`, `packages/viz/package.json` to depend on `@burn/ui` (IconButton, Timestamp), and otherwise only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** IconButton (BW-06-C02), Timestamp (BW-06-C04); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C16 · OperationMap (viz)

- **Goal:** The case map on a 2D canvas: wallets in columns by the steps money took to reach them, funds and payer, signer and cosigner roles, crowds as capsules, with replay and the shared camera controls.
- **Files touched:** `packages/viz/src/views/OperationMap/{OperationMap.tsx,OperationMap.module.css,OperationMap.test.tsx,OperationMap.stories.tsx,index.ts,README.md}`, export line in `packages/viz/src/views/index.ts`, `packages/viz/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Toolbar (BW-06-C07), Legend (BW-06-C08), Scrubber (BW-06-C15); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M

### BW-06-C17 · VizAxis (viz)

- **Goal:** Axis ticks and labels styled from tokens (visx axis).
- **Files touched:** `packages/viz/src/parts/VizAxis/{VizAxis.tsx,VizAxis.module.css,VizAxis.test.tsx,VizAxis.stories.tsx,index.ts,README.md}`, export line in `packages/viz/src/parts/index.ts`, `packages/viz/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C18 · TimelineView (viz)

- **Goal:** Events on a time axis, with the replay's clock head. Brushing sets the shared time window; a click moves the shared clock.
- **Files touched:** `packages/viz/src/views/TimelineView/{TimelineView.tsx,TimelineView.module.css,TimelineView.test.tsx,TimelineView.stories.tsx,index.ts,README.md}`, export line in `packages/viz/src/views/index.ts`, `packages/viz/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** VizAxis (BW-06-C17), VizTooltip (BW-06-C13), FilterChip (BW-06-C11), BW-06-20; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** M

### BW-06-C19 · ProofView (viz)

- **Goal:** One hypothesis or claim as a tree: what the case gives for it and against it, the receipts under each, and every gap. With nothing picked, every hypothesis and claim, those with gaps first.
- **Files touched:** `packages/viz/src/views/ProofView/{ProofView.tsx,ProofView.module.css,ProofView.test.tsx,ProofView.stories.tsx,index.ts,README.md}`, export line in `packages/viz/src/views/index.ts`, `packages/viz/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** ScrollArea (BW-02-C05); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-06-C20 · CampaignView (viz)

- **Goal:** Is it the same crew again? Launches as rows in time, the wallets that stand behind more than one of them as columns, and at each crossing how many transfers upstream the wallet is (ADR-045).
- **Files touched:** `packages/viz/src/views/CampaignView/{CampaignView.tsx,CampaignView.module.css,CampaignView.test.tsx,CampaignView.stories.tsx,index.ts,README.md}`, export line in `packages/viz/src/views/index.ts`, `packages/viz/README.md` (the list of views), the CampaignView rows in `docs/09-visualization.md`, its baselines in `apps/workshop/__vis__/linux/packages/viz/src/views/CampaignView/`
- **Depends on:** BW-06-33, ScrollArea (BW-02-C05); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** On the crew fixture it says one wallet stands behind 8 of 12 launches, and shows the service set aside with its count (test); picking a mark lists its transfers in order and selects the wallets on the path in every view (test); setting a wallet aside, or counting a service, changes the sentence and is given to the host (test); the reach can be cut from three steps to the creators alone (test); a launch nothing shared is behind reads apart from one with no funding on record, one funded only after it, and one with no time (test); on the launch desk it draws at most 32 columns and says how many it leaves out (test); marks are one Tab stop, moved between with the arrow keys (test); it never says owner (test). Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Its tab in the app and showing the path in the map (the next ticket); buyers, promoters and exits (ADR-045); saving the analyst's overrides to the case; new tokens (open a token ticket)
- **Estimate:** M
