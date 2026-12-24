# Perf harnesses

BW-06-14 (GraphView), BW-06-16 (OperationMap) and BW-06-43 (both, on the case the app opens): the views in a real browser, measured against
the budgets in [08-guardrails](../../../../docs/08-guardrails.md). The projections' own speed is
benchmarked in [packages/viz/bench](../../../../packages/viz/bench/README.md).

```sh
pnpm --filter @burn/web build:perf       # the perf page, into dist/perf
pnpm --filter @burn/web perf             # all of them
PERF_GPU=d3d11 PERF_BUDGETS=1 pnpm --filter @burn/web perf   # on the GPU, budgets held
```

## What runs

`perf.html` (`src/perf`) mounts one view on a case a worker builds from the fixtures generator:

| View                         | Case                                                                                                            | Measured                                                                                                                                                         |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GraphView (`graph.perf.ts`)  | The launch desk cut to 20,000 nodes and 60,000 edges: its best-connected nodes and the first edges between them | Open with the layout from cache; 2s idle; pan and zoom; a theme switch; a filter put on and taken off; the local view two rings out from the best-connected node |
| OperationMap (`map.perf.ts`) | The whole launch desk (about 1,800 wallets and 68,000 funds links)                                              | Open with the layout from cache; 2s idle; pan and zoom; a theme switch; Play across the whole case                                                               |
| Both (`desk.perf.ts`)        | The desk as the app opens it (7,295 nodes, 28,180 links), small enough for the map to draw link by link         | The pointer swept across; pan and zoom; the graph's busiest hub dragged, and the map dragged from its middle; Play                                               |

`src/perf/probe.ts` counts every WebGL draw call and every clear of a 2D canvas on the page (those in one task make one paint) and times each
animation frame. Each spec writes `test-results/perf/<view>.json`:

- `open`, `filterHide`, `filterShow`, `theme`, `localDepth2`: milliseconds from the action to its first paint.
- `hubPull…`: the busiest hub dragged with what hangs from it. The spec finds it with the camera keys and
  fails if no node moved, since a drag that misses pans, which costs next to nothing.
- `…FrameP95`: the 95th percentile of how long each painting frame lasted, to the next frame.
  Frames that drew nothing are left out.
- `…LagP95`: the 95th percentile of how long after a painting frame began the GPU had finished it. Chromium asks
  a page for its next frame on the display's beat however far behind the GPU is, so a frame's length alone passed at
  16.8ms on a graph that drew about ten frames a second (BW-06-43).
- `…Freeze`: the longest the page went without a frame.
- `…WorkP95`: the 95th percentile of each frame's animation-frame work on the main thread.

Idle must paint nothing, on any machine: that check always holds.

## The gates

- **Regressions.** With `PERF_BASELINE` naming a folder of results from the base branch (CI's perf
  workflow runs it first, on the same runner), a metric fails when it's more than 10% slower than
  the base's, and by more than a frame (17ms), or 4ms for a frame's work: one commit measured
  against itself differs by that. A metric over its limit is measured again, up to three times,
  and the best counts. The times to first paint and each frame's main-thread work (`…WorkP95`) are
  held everywhere; frame times, lag and freezes only with `PERF_GPU`, since in software a frame lasts
  as long as the rasteriser takes: seconds at these sizes.
- **Budgets.** With `PERF_BUDGETS=1` the specs also hold each metric that has a budget to it.
  Run that on a machine that draws on its GPU (`PERF_GPU` names the ANGLE backend: `d3d11`,
  `metal` or `vulkan`). CI's runners draw in software, where no frame budget can hold, so CI gates
  regressions only and posts the numbers.
- **`PERF_QUICK=1`** pans and zooms in fewer steps, for runners that draw in software. CI sets it.

## Where the views stand

Measured on 2026-12-24 on an Intel Iris Xe (`PERF_GPU=d3d11`), on mains power, after BW-06-47. Every
budget holds.

| Metric                               |       Now | Budget |
| ------------------------------------ | --------: | -----: |
| GraphView pan and zoom, p95 frame    |    16.7ms | 16.7ms |
| GraphView pan and zoom, p95 lag      |      29ms |   50ms |
| GraphView local depth 2              |      56ms |  100ms |
| GraphView filter on / off            | 58 / 76ms |  100ms |
| GraphView theme switch               |      15ms |  100ms |
| OperationMap open                    |      0.6s |     1s |
| OperationMap pan and zoom, p95 frame |    16.7ms | 16.7ms |
| OperationMap pan and zoom, p95 lag   |      29ms |   50ms |
| OperationMap theme switch            |      13ms |  100ms |
| OperationMap replay, p95 frame       |    16.7ms |   33ms |

The desk as the app opens it, before BW-06-42 (`f79b9b3`, measured with this harness) and now. It
failed five of the budgets then:

| Step                    | Lag before | Lag now | Freeze before | Freeze now |
| ----------------------- | ---------: | ------: | ------------: | ---------: |
| GraphView, hover        |      213ms |   120ms |         117ms |       50ms |
| GraphView, pan, zoom    |      103ms |    28ms |         200ms |       17ms |
| GraphView, hub drag     |      344ms |    51ms |         283ms |       33ms |
| OperationMap, hover     |      165ms |    50ms |         133ms |       17ms |
| OperationMap, pan, zoom |      438ms |    33ms |         133ms |       17ms |
| OperationMap, drag      |      520ms |    33ms |         150ms |       17ms |
| OperationMap, Play      |      473ms |    44ms |         133ms |       17ms |

Numbers before BW-06-43 said 16.8ms for all of these: they timed how often the page was asked for a
frame, not when the GPU had drawn it. On battery the same laptop is two to four times as slow, so
measure on mains power. Chromium rounds frame times to 0.1ms, so a frame on a 60Hz display's beat
reads 16.7 or 16.8; the budget check allows that step.

The hub drag read 47 to 56ms over four runs, so its budget is 60ms: most of the case moves with that
hub, and sigma writes each moved node again. Nothing holds hover's lag.

Three names changed because what they measured was wrong. `hubDrag` pressed the middle of the stage
after zooming, where there was no hub, and timed a pan. `filter` and `filterOff` came out near 1ms on
CI: there one software frame lasts longer than the second of quiet the spec waited for, so a frame
left over from the last action was taken for the filter's. The spec now waits for three empty frames
as well.

GraphView's pan starts from empty canvas, since a drag on a node moves the node. The filter's times are to its first paint,
which has every node and link right and no label of a hidden node; labels that take the freed space
follow within about half a second.
