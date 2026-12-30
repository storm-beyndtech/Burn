# 09 · Visualization

## One index, many views

Every chart reads a **projection** of the knowledge-graph index (02-architecture). No view talks to another view.

| Projection or store | Built from | Holds | Used by |
|---|---|---|---|
| `projections/graph.ts` | the whole index | All node and edge kinds, filtered by kind, tier, confidence and time | GraphView |
| `projections/operation.ts` | wallet, token, tx and program nodes, plus funds, pays-fee-for, signs and cosigns edges (a role drawn between wallets keeps its transactions; only funds move value) | Entities and flows with amounts (integer base units: lamports or wei, with chain and asset) and time | OperationMap, SankeyView, HeatmapView |
| `projections/proof.ts` | hypotheses, claims, observations, and the cites, supports and contradicts edges | For one hypothesis or claim: evidence for and against by tier, the receipts under each, and the gaps | ProofView |
| `projections/crew.ts` | token nodes, launches edges and dated, observed SOL transfers | For each launch, the wallets up to three transfers upstream that stand behind more than one, with the transfers that say so; and why a launch can't be traced | CampaignView |
| `projections/timeline.ts` | transfers, observations, agent runs | Time-sorted events with node ids | TimelineView, WaterfallView, replay |
| `store/selection.ts` (zustand) | user input | `selectedIds` and `hoveredId` (knowledge-graph node ids), `timeWindow`, the replay's `cursor` | everything, including popouts |

Projections subscribe to the index, so a changed file updates every open view incrementally.

**GraphView and OperationMap are two views of the same index.**
- Selecting a wallet in either one highlights it in the other, in the Inspector, and in any popout window.
- They also share the layout worker and the camera controls.
- The contract test BW-06-13 checks this.

How the views share the store:
- Brushing the timeline writes `timeWindow`, and the map, graph, Sankey and heatmap filter to it.
- The replay has one clock, the store's `cursor`: playing or stepping the map moves the timeline's head, and a click on the timeline moves the map's clock (BW-06-20).
- A contract harness (BW-06-06) checks that every view reads and writes the store the same way.

## The replay is the reference

The KYLIE replay draws its operation map with its own canvas renderer (rugburn-client `app/casefiles/kylie-2026-001/case/map-renderer.ts` at `33d4a49`). That renderer is the **visual and behavioural reference** for GraphView, OperationMap and TimelineView (ADR-027): directional funding paths, recognisable branches, deliberate negative space, distinct convergence points, layer toggles, hover and the timeline clock. OperationMap is ported from it and draws on its own 2D canvas, with its links in WebGL under it; GraphView draws with sigma.js (ADR-044). Both read the shared knowledge-graph index, the one selection and the one clock, and take their colours from the same skin.

A case opens on the map. Every view answers one question, and a new view needs a question the others can't answer: when a case can't be read in any of them, that case is the reason for the next one.

| View | Its question |
|---|---|
| OperationMap | Who did which job, and where did the money go? |
| TimelineView | What happened first? |
| GraphView | What is connected to this? |
| ProofView | Why do we believe this, and where is it weak? |
| CampaignView | Is it the same crew again? |

**The picture has to hold from a distance** (BW-06-36 to BW-06-39, Storm's review of 2026-12-23):

- **Colour carries meaning.** Money is the ember, on the map and in the graph, so a case reads as the burn moving through a pipeline. The wallets it runs through have the colour of their job (`--job-*`): green where money comes in, the ember and its tint where it moves on, purple where it gathers or stops. A job without a rule stays neutral, and so does a link that isn't money, unless it is about a wallet where money comes in (green) or gathers or stops (purple).
- **Size carries weight.** Busy wallets and hubs are drawn larger, so the shape of a case shows before any name does.
- **One kind of graph, at every size** (BW-06-45). Each node hangs from the hub it belongs to, by money before paperwork, so a case reads as bursts joined by bridges, whether it has 200 nodes or 10,000. Links across that shape are faint; past 4,000 links they aren't drawn at all, and the graph says so. Hovering or picking a node draws all of its own. What nothing links to stands in a small block under the rest.
- **No white in the graph** (BW-06-46). On a dark theme a near-white mark outshines the money, and a crowd of them blurs. Every job colour keeps its hue at a size of two pixels. A transaction has its wallet's colour, so a burst is one colour.
- **Not a bubble map.** Small dots, burst trees and ember trails: no large bubbles, no colour per cluster, and no depth or turning, which would hide links behind links.
- **Names come with zoom.** From far off only the names that matter most are drawn; the rest appear as there is room to read them. A name is whole where it has room, short where it has less, and left out where it would lie on another (BW-06-48). The one hovered or picked is always whole. Each stands on a plate of the canvas's own colour, so no line shows between its letters; off a picked path names go, rather than fade past reading (BW-06-54). Words are in the UI font, addresses in mono.
- **Main flows first** (BW-06-49). Past 160 ribbons the map draws each crowd's widest way in and out in full, and the rest as threads behind them, thinner the further off, so a case of thousands of wallets still has a shape. A picked path is drawn in full, up to 40 pairs of wallets; past that it softens and narrows, so that a busy wallet isn't a block of ember (BW-06-59). The current along it is calm: small off-white dots (`--map-current`) for a few seconds after a click. They keep one pace on screen at any zoom, fade as more paths are lit, and move on a canvas of their own, so the map isn't drawn again for them (BW-06-52). Flames, a yellow tip that cools to the ember, are kept for what happens: a replay, and later an agent at work.
- **The analyst can rearrange it.** Wallets, crowds and graph nodes drag, and stay where they are put until Re-layout. In the graph the forces that laid the case out answer the drag (BW-06-47): a burst trails its hub and closes round it again, bursts across a bridge lean after it, what is in the way makes room, and what the drag doesn't reach stays exactly where it was. Nothing leans back. A place is presentation, never evidence.
- **Nothing stands over the picture unasked.** The key opens from a button, and a control appears only when the case has something for it.

## Spatial continuity

An analyst moving through a case should see an operation evolve, not a diagram that rearranges itself. So the graph views keep the analyst's mental map:

- **Positions persist.** Layout positions are per-view state, seeded from the previous positions. When nodes are added, filtered or revealed by time, only the new or changed nodes are placed; everything else stays where it was (incremental layout).
- **No movement for its own sake.** No full-graph re-layout on a timeline step, a layer toggle or a filter change; no recentring when you select something; no force-directed drift during analysis: the graph's springs act only while the analyst drags a node and as it settles. The layout worker runs when the analyst asks, or when new nodes need a place.
- **A reset is explicit.** "Re-layout" is a command with its own name and an undoable result, so it can't be mistaken for an ordinary state change.
- **Stability isn't rigidity.** When kept positions start to mislead (overlaps, false closeness, large empty areas as the case grows), the view offers a re-layout rather than silently keeping them.
- **Layout is not evidence.** Coordinates are presentation state. Two nodes sitting close together never means common ownership, coordination or confidence; only edges backed by receipts say that. Positions are never written to the case or shown as a finding.

The acceptance test lives in M6 (BW-06-18): with the replay as the visual control, scrub the timeline forward and back, toggle each KYLIE layer (Funding, Buyers, Exit, Payouts, Cash-out), and confirm that unchanged entities keep their positions, that selection stays consistent across the graph, the map, the timeline and the Inspector, that an explicit re-layout is distinguishable from ordinary changes, and that nothing reads proximity as a relationship. The same test runs on a drainer fixture, checking that expanding a transfer path doesn't displace unrelated entities.

This principle comes from research note R2.3 (8 December 2026), which drew on incremental-layout practice (yWorks), Cytoscape.js's split between layout and viewport, and the replay's own renderer. It is a design rule to validate in M6, not a known defect in the replay.

## The views

Each one is a view like any other, so it can be dragged, split, stacked, hidden, maximised or popped out, and none of them needs new chrome.

| View | Shows | Library | Milestone |
|---|---|---|---|
| GraphView | The knowledge graph, Obsidian-style: **local** (depth 1–3 around the selection) or **global**; filters by node kind, edge kind, tier, minimum confidence and time; colour groups (ordered `{query → colour}` rules, first match wins); edge style by tier (solid observed, dashed derived, dotted hypothesis), and reported money fainter and in short dashes | sigma.js + graphology (MIT) | M6 |
| OperationMap | The case map: wallets in columns by how many steps the money took to reach them, each with its job and the rule behind it, crowds as capsules and ribbons, with replay over an elastic clock; ported from the replay's map | our own 2D canvas, ported from the replay, with links in WebGL (ADR-044) | M6 |
| TimelineView | Events on a time axis, brush. Opened up, the busiest wallets each have a line from first transfer to last, in the order they appear, linked to whoever paid them first; colour only for the wallet being read (BW-06-55) | visx (MIT) + d3-scale/time (ISC) | M6 |
| ProofView | One hypothesis or claim as a tree: evidence for and against it, the receipts under each, and every gap; with nothing picked, all of them, those with gaps first. It says what the case records and never that a receipt was verified, until `burn verify` results are in the index (M9) | our own DOM and SVG | M6 |
| CampaignView | A row for each wallet that stands behind more than one launch, up to three transfers upstream, with a mark for each launch, first to last: the nearer the wallet, the taller. Under them, the open wallet's launches and the transfers behind the one picked. A likely service is set aside with its count, and the analyst can overrule it (ADR-045) | our own DOM | M6 |
| HeatmapView | Activity by wallet × hour or day, or funder × cohort | visx heatmap (MIT) | M17 |
| SankeyView | Value flow from funders through hubs to exits, reconciled to the base unit (lamport or wei) | d3-sankey (ISC) rendered with visx | M17 |
| WaterfallView | One bar per agent or API call: start, duration, cost, result, with a totals row | visx (MIT) | M10 |

**Reported transfers.** A transfer whose row names no transaction is reported, not proved (ADR-031, amendment 12). Every view shows it differently from observed money, and says how many there are:
- **Graph and map:** the money's own colour, fainter and in short dashes, with a line in the key. From far off the map's ribbons are only fainter, where dashes would break up the shape of the case. The graph can filter on it.
- **Timeline:** fainter in the bars of the case and of each wallet.
- **Campaign:** a mark that rests on one is broken in the middle, and the transfers behind it say which.

**Why two renderers.** The graph has to hold 20,000 nodes anywhere on screen, which WebGL does well. The map has to be read, so it draws little: columns, capsules, ribbons and a few labels, which a 2D canvas does with our own code (ADR-044). Its links are the exception: a 2D canvas took an integrated GPU hundreds of milliseconds a frame for the launch desk's 2,250, so they are drawn in WebGL on a canvas under it (BW-06-44). They share the skin, the selection, the clock, the camera controls and the perf harness.

**Why visx.** It's low-level React plus d3 with no default look, so every pixel comes from our tokens. That's how the charts end up looking like part of the app instead of a dashboard plug-in.

**Apache ECharts** (Apache-2.0) is the fallback only if a view blows its perf budget, because it renders on canvas and handles 100k+ points.

**Skipped:**
- Recharts, which is hard to skin all the way.
- Highcharts, which needs a commercial licence.
- Plotly, which is heavy.

## The agent-run file

`agent-runs.jsonl` in the case folder has one line per call:

```json
{"id":"call-0142","run":"run-007","tool":"chain_transaction","start":"2026-11-27T12:04:11.120Z","end":"2026-11-27T12:04:12.480Z",
 "cost":{"credits":10,"usd":null},"result":"ok","receipts":["sha256:…"],"producedIds":[],"request":"…","response":"…"}
```

`run` is the agent run the call belongs to, and `receipts` are the chain reads it touched (ADR-026). `result` is one of `ok`, `cached`, `error`, `timeout` or `refused` (a budget or a switched-off tool group stopped it). A call that ended in `error`, `timeout` or `refused` also carries a `reason`. `usd` is `null` when the price isn't known, never 0.

The waterfall colours bars by result and labels them with the tool. The rollup sums cost by tool, by result and by hour. Clicking a bar shows the call in AgentCallViewer, in the Inspector's place: a tab in the centre would cover the waterfall it was picked from. The axis spans the calls on screen, and the shared time window narrows them.

## Work modes

A mode is a layout envelope preset (02-architecture). The user can rearrange anything inside a mode, and their arrangement is saved per mode and per case. "Reset mode" brings the preset back. Modes never add chrome.

```
INVESTIGATE                         REVIEW
┌──┬────────┬──────────────┬──────┐ ┌──┬────────┬──────────────┬──────┐
│A │Explorer│ map │timeline│Insp. │ │A │Entities│ note.md      │Rcpts │
│  │        ├──────────────┤rcpts │ │  │        ├──────────────┤+back-│
│  │        │sankey│heatmap│      │ │  │        │ source tx    │links │
└──┴────────┴──────────────┴──────┘ └──┴────────┴──────────────┴──────┘
PUBLISH                             AGENT OPS
┌──┬────────┬──────────────┬──────┐ ┌──┬────────┬──────────────┬──────┐
│A │Outline │ draft.md     │Claims│ │A │Runs    │ waterfall    │Call  │
│  │        │ (preview)    │check │ │  │        ├──────────────┤detail│
│  │        │              │      │ │  │        │ cost rollup  │      │
└──┴────────┴──────────────┴──────┘ └──┴────────┴──────────────┴──────┘
```

| Mode | For | Notes |
|---|---|---|
| Investigate | Following money | The map is the main tab. Brushing the timeline filters everything |
| Review | Checking a claim against its source | A note sits beside the receipt it cites |
| Publish | Getting a write-up ready | The inspector lists every claim in the draft with its receipt and flags unsupported ones. That's how "we only publish what we verified" shows up in the UI |
| Agent Ops | Seeing what agents did and what it cost | Waterfall plus rollup, and the Runs view |
| Start | First-time users (M15) | QuickStart and Guide in the centre, Inspector with plain-language explanations. See [17-guided-mode](17-guided-mode.md) |

How modes behave:
- Switching modes keeps the selection and the open files.
- A user's edits to a mode are saved per mode, and "Reset mode" restores the preset.
- Modes are switched from the TitleBar's SegmentedControl, with Ctrl/Cmd-1 to 5, or from the palette.
