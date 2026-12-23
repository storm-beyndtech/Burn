# Projection benchmarks

How fast the viz projections are where the views wait on them (BW-06-16). `projections.bench.ts` runs on the whole launch desk (seed 1, about 24,500 nodes and 122,000 edges), made by the fixtures generator, and writes each result to `test-results/bench/<name>.json`:

| Benchmark                             | What it measures                                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `launch-desk-operation-build`         | The operation projection (OperationMap's wallets, flows and roles) built from the index          |
| `launch-desk-timeline-build`          | The timeline projection (TimelineView's events, with the 2,000 agent runs) built from the index  |
| `launch-desk-crew-build`              | The crew projection: 120 launches traced three transfers upstream, which has 200ms               |
| `launch-desk-projections-change-note` | One transaction note changed: the incremental index, then both projections following it          |
| `launch-desk-global-graph`            | GraphView's global projection of the whole index                                                 |
| `launch-desk-local-depth2`            | GraphView's local projection two rings out from the desk wallet, which 08-guardrails gives 100ms |
| `launch-desk-case-layout`             | OperationMap's jobs and columns (BW-06-27) for every wallet and pair, which has 200ms            |

## Running them

```sh
pnpm --filter @burn/viz bench
```

Generating and indexing the desk takes a few seconds; a full run takes about half a minute.

## The regression gate

The index benchmarks' own gate (`packages/case-model/bench/gate.ts`, explained in the README beside it): with `BENCH_BASELINE` naming a folder of results from another run, each benchmark fails when its median is more than 10% slower than the result of the same name, after up to three attempts that measure both sides again. `.github/workflows/perf.yml` runs both packages' benchmarks on every pull request against its base branch and posts the numbers as the `bench-<commit>` artifact. The local depth-2 projection is also held to its 100ms budget, and the case layout and the crew projection to their 200ms.

## What it doesn't check

How fast the canvases draw. Frame times, idle paints and open times are the browser harness's (`apps/web/e2e/perf`, BW-06-14 and BW-06-16).
