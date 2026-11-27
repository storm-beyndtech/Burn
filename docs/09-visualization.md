# 09 · Visualization

## One index, many views

Every chart reads a **projection** of the knowledge-graph index (02-architecture). No view talks to another view.

| Projection or store | Built from | Holds | Used by |
|---|---|---|---|
| `projections/graph.ts` | the whole index | All node and edge kinds, filtered by kind, tier, confidence and time | GraphView |
| `projections/operation.ts` | wallet, token, tx and program nodes, plus funds and signs-for edges | Entities and flows with amounts (lamports) and time | OperationMap, SankeyView, HeatmapView |
| `projections/timeline.ts` | transfers, observations, agent runs | Time-sorted events with node ids | TimelineView, WaterfallView, replay |
| `store/selection.ts` (zustand) | user input | `selectedIds` and `hoveredId` (knowledge-graph node ids), `timeWindow` | everything, including popouts |

Projections subscribe to the index, so a changed file updates every open view incrementally.

**GraphView and OperationMap are two views of the same index.**
- Selecting a wallet in either one highlights it in the other, in the Inspector, and in any popout window.
- They also share the layout worker and the camera controls.
- The contract test BW-11-07 checks this.

How the views share the store:
- Brushing the timeline writes `timeWindow`, and the map, graph, Sankey and heatmap filter to it.
- A contract harness (BW-10-04) checks that every view reads and writes the store the same way.

## The views

Each one is a view like any other, so it can be dragged, split, stacked, hidden, maximised or popped out, and none of them needs new chrome.

| View | Shows | Library | Milestone |
|---|---|---|---|
| GraphView | The knowledge graph, Obsidian-style: **local** (depth 1–3 around the selection) or **global**; filters by node kind, edge kind, tier, minimum confidence and time; colour groups (ordered `{query → colour}` rules, first match wins); edge style by tier (solid observed, dashed derived, dotted hypothesis) | sigma.js + graphology (MIT) | M11 |
| OperationMap | Entities and flows as a network, with replay over time | sigma.js + graphology (MIT), ForceAtlas2 in a worker | M12 |
| TimelineView | Events on a time axis, density strip, brush | visx (MIT) + d3-scale/time (ISC) | M13 |
| HeatmapView | Activity by wallet × hour or day, or funder × cohort | visx heatmap (MIT) | M14 |
| SankeyView | Value flow from funders through hubs to exits, reconciled to the lamport | d3-sankey (ISC) rendered with visx | M15 |
| WaterfallView | One bar per agent or API call: start, duration, cost, result, with a totals row | visx (MIT) | M16 |

**Why sigma for GraphView too.** It's the same renderer as the map, so both share the layout worker, the camera, the skin and the perf harness.

**Why visx.** It's low-level React plus d3 with no default look, so every pixel comes from our tokens. That's how the charts end up looking like part of the app instead of a dashboard plug-in.

**Apache ECharts** (Apache-2.0) is the fallback only if a view blows its perf budget, because it renders on canvas and handles 100k+ points.

**Skipped:**
- Recharts, which is hard to skin all the way.
- Highcharts, which needs a commercial licence.
- Plotly, which is heavy.

## The agent-run file

`agent-runs.jsonl` in the case folder has one line per call:

```json
{"id":"run_0142","tool":"helius.getTransactions","start":"2026-11-27T12:04:11.120Z","end":"2026-11-27T12:04:12.480Z",
 "cost":{"credits":10,"usd":null},"result":"ok","producedIds":["OBS-014"],"request":"…","response":"…"}
```

`result` is one of `ok`, `error`, `cached` or `timeout`.

The waterfall colours bars by result and labels them with the tool. The rollup sums cost by tool, by result and by hour. Clicking a bar opens AgentCallViewer in a tab.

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
| Start | First-time users (M19) | QuickStart and Guide in the centre, Inspector with plain-language explanations. See [17-guided-mode](17-guided-mode.md) |

How modes behave:
- Switching modes keeps the selection and the open files.
- A user's edits to a mode are saved per mode, and "Reset mode" restores the preset.
- Modes are switched from the TitleBar's SegmentedControl, with Ctrl/Cmd-1 to 5, or from the palette.
