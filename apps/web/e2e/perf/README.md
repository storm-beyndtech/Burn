# Perf harnesses

BW-06-14 (GraphView) and BW-06-16 (OperationMap): the views in a real browser, measured against
the budgets in [08-guardrails](../../../../docs/08-guardrails.md). The projections' own speed is
benchmarked in [packages/viz/bench](../../../../packages/viz/bench/README.md).

```sh
pnpm --filter @burn/web build:perf       # the perf page, into dist/perf
pnpm --filter @burn/web perf             # both harnesses
PERF_GPU=d3d11 PERF_BUDGETS=1 pnpm --filter @burn/web perf   # on the GPU, budgets held
```

## What runs

`perf.html` (`src/perf`) mounts one view on a case a worker builds from the fixtures generator:

| View                         | Case                                                                                                            | Measured                                                                                                                                           |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| GraphView (`graph.perf.ts`)  | The launch desk cut to 20,000 nodes and 60,000 edges: its best-connected nodes and the first edges between them | Open with the layout from cache; 2s idle; pan and zoom; a theme switch; a filter change; the local view two rings out from the best-connected node |
| OperationMap (`map.perf.ts`) | The whole launch desk (about 1,800 wallets and 76,000 links)                                                    | Open with the layout from cache; 2s idle; pan and zoom; a theme switch; Play across the whole case                                                 |

`src/perf/probe.ts` counts every WebGL draw call (draws in one task make one paint) and times each
animation frame. Each spec writes `test-results/perf/<view>.json`:

- `open`, `filter`, `theme`, `localDepth2`: milliseconds from the action to its first paint.
- `…FrameP95`: the 95th percentile of how long each painting frame lasted, to the next frame.
  Frames that drew nothing are left out.
- `…WorkP95`: the 95th percentile of each frame's animation-frame work on the main thread.

Idle must paint nothing, on any machine: that check always holds.

## The gates

- **Regressions.** With `PERF_BASELINE` naming a folder of results from the base branch (CI's perf
  workflow runs it first, on the same runner), a metric fails when it's more than 10% slower than
  the base's, and by more than 1ms. A metric over its limit is measured again, up to three times,
  and the best counts. The times to first paint and each frame's main-thread work (`…WorkP95`) are
  held everywhere; frame times (`…FrameP95`) only with `PERF_GPU`, since in software a frame lasts
  as long as the rasteriser takes: seconds at these sizes.
- **Budgets.** With `PERF_BUDGETS=1` the specs also hold each metric that has a budget to it; the
  graph's filter change is only recorded and compared.
  Run that on a machine that draws on its GPU (`PERF_GPU` names the ANGLE backend: `d3d11`,
  `metal` or `vulkan`). CI's runners draw in software, where no frame budget can hold, so CI gates
  regressions only and posts the numbers.
- **`PERF_QUICK=1`** pans and zooms in fewer steps, for runners that draw in software. CI sets it.

## Where the views stand

Measured on 2026-12-22 on an Intel Iris Xe (`PERF_GPU=d3d11`), on mains power, after BW-06-25:

| Metric                               |    First run |       Now | Budget |
| ------------------------------------ | -----------: | --------: | -----: |
| GraphView pan and zoom, p95 frame    |    233–333ms |    16.8ms | 16.7ms |
| GraphView local depth 2              |        191ms |      73ms |  100ms |
| GraphView filter change              |    304–380ms | 106–255ms |  100ms |
| GraphView theme switch               | not measured |     476ms |  100ms |
| OperationMap open                    |         2.2s | 0.97–1.0s |     1s |
| OperationMap pan and zoom, p95 frame |        267ms |    16.7ms | 16.7ms |
| OperationMap theme switch            | not measured |     341ms |  100ms |
| OperationMap replay, p95 frame       |        383ms |      50ms |   33ms |

Chromium rounds frame times to 0.1ms, so a frame on a 60Hz display's beat reads 16.7 or 16.8; the
budget check allows that step. On battery the same laptop is about twice as slow, so measure on
mains power.

Still over: the map's replay and theme switch, which BW-06-28 takes with its canvas renderer, and
the graph's filter and theme switch at this size, which BW-06-29 takes. sigma drops and adds items
one by one, and re-evaluates every item when the colours change.
