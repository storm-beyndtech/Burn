# Index benchmarks

How fast the knowledge graph is where people wait on it (BW-04-16). `index.bench.ts` measures two cases, both made by the fixtures generator, so nothing in them is invented:

| Case            | What it is                                                            | Size                                                                           |
| --------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `launch-desk`   | The launch desk, seed 1                                               | about 24,500 nodes and 122,000 edges                                           |
| `synthetic-50k` | The launch desk at seeds 1 and 2 side by side, each in its own folder | about 49,000 nodes and 244,000 edges, the synthetic case 08-guardrails budgets |

Each case runs the same benchmarks, and each one's result is written to `test-results/bench/<case>-<benchmark>.json`:

| Benchmark             | What it measures                                                                                                      |
| --------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `build`               | The full build from every file                                                                                        |
| `change-note`         | One wallet note changed, through the incremental index                                                                |
| `remove-source`       | The hub's wallet-history export removed, with a live view of the hub open: the index update and the view's new answer |
| `hub-view`            | Depth 2 from the desk wallet, filtered and capped at the 2,000 edges a view draws                                     |
| `ordinary-view`       | The same query from the wallet in the middle by edge count                                                            |
| `hub-depth2-uncapped` | Depth 2 from the desk wallet with no cap: over 100,000 edges, so a display cap can't hide slow analysis               |
| `search`              | A search that matches many nodes                                                                                      |

## Running them

```sh
pnpm --filter @burn/case-model bench
```

Generating the cases takes a few seconds, and a full run takes about two minutes. The tables print when the output is a terminal; the numbers are always in the JSON files.

## The regression gate

With `BENCH_BASELINE` naming a folder of results from another run, each benchmark is compared with the result of the same name, and fails when its median is more than 10% slower. One process can run a whole benchmark faster or slower than the next process running the same code, by up to a fifth on the millisecond queries. So a benchmark over the limit is measured again, up to three times in all, on both sides: this commit and the baseline's, each in a new process. It fails if the middle of this commit's medians is still more than 10% over the middle of the baseline's. The gate is `gate.ts`, and the viz benchmarks use it too. A failure doesn't stop the run: every benchmark still writes its numbers. A benchmark with no baseline result is recorded and not compared.

`BENCH_BASE_CHECKOUT` names the installed checkout the baseline came from, which is where the gate measures the baseline's side again. Without it only this commit is measured again, so a baseline that happened to be fast stays fast. The JSON files, and the summary made from them, hold this commit's last measurement and the baseline's first; a failure's message lists every median on both sides.

`.github/workflows/perf.yml` runs this on every pull request: it benchmarks the base branch first on the same machine, then the pull request against those results, writes a table of both to the job summary, and posts both folders as the `bench-<commit>` artifact. A push to `main` records its numbers.

To compare locally, keep one run's results and point the next at them:

```sh
cp -r test-results/bench test-results/bench-base
BENCH_BASELINE=test-results/bench-base BENCH_BASE_CHECKOUT=<absolute path of that checkout> pnpm --filter @burn/case-model bench
```

## What it doesn't check

The budgets themselves (08-guardrails) are checked elsewhere: the 1.5s build and the 50ms main-thread rule in a real browser against the worker (`packages/fixtures/test/index-worker.browser.test.ts`), and the capped depth-2 query within 20ms in `packages/fixtures/test/query.test.ts`. These benchmarks run in Node, outside a worker, and catch a change that makes any of this slower than before.
