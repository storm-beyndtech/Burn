# 16 · Analyst workflows (M17)

These are the tools that make the workstation useful to a working investigator rather than just pretty. Everything here sits on the knowledge-graph index, writes plain files into the case folder, and is visible in the analyst log.

## Pivots: one click from a wallet to the next question

| Pivot | Question it answers | Runs on | Output |
|---|---|---|---|
| **Funders** | Who funded this wallet, up to n hops back, and with what amounts and when? | Local `funds` edges first. "Fetch more" goes to ApiSource | Funding tree, plus a QueryResult tab |
| **Siblings** | Which other wallets were funded the same way (same funder, exact amount, within a time window)? | Local index, plus optional fetch | Sibling list with the matching rule shown |
| **Timing pattern** | When is this wallet active, and which wallets act within seconds of it? | Local timeline projection | Activity histogram and a co-timed wallet list |

- **Where pivots live.** The Inspector shows a PivotBar for any selected entity. The same pivots are commands (`pivot.funders`, `pivot.siblings`, `pivot.timing`), so they're in the palette with keybindings.
- **Results are a view.** Each result opens in a QueryResult tab and highlights in GraphView and the map through the shared selection.
- **Local is free.** Local pivots cost 0 credits. A fetch shows its estimate before it runs.

## Saved queries and repeatable traces

- **Saved query.** The query API's options plus a name and a note, saved as `queries/<slug>.json` in the case. Re-running it on an unchanged case gives identical results.
- **Trace.** An ordered list of pivots and queries with parameters, saved as `traces/<slug>.json`.
  - Re-running a trace shows a diff against the last run: nodes added, nodes gone, edges changed.
  - Each step records its cost and duration (TraceStep).
- **The SavedQueries view** lists both, with last-run time and cost.
- **Plain files.** Queries and traces are reviewable in git like any other case file.

## Credit cost meter

- **Before.** Every API-backed action estimates its credits first. Nothing calls the API without an estimate.
- **After.** The actual cost is recorded from the response.
- **Budget.** The CostMeter in the StatusBar shows spent against the case budget, plus the pending estimate. Above a threshold a confirmation Dialog asks first, and over budget the action is blocked with a clear message.
- **Totals reconcile.** They always match the sum of call records (tested), and the same records feed the Agent Ops waterfall.

## Analyst log

`analyst-log.jsonl` in the case, append-only:

```json
{"t":"2026-11-27T13:10:02Z","action":"pivot.siblings","ids":["WAL-001"],"params":{"window":"24h","amount":"2.002"},"credits":0,"reason":"check the exact-amount pattern","result":"17 siblings"}
```

- **What gets logged.** Every pivot, query, trace run, tier change and claim edit appends a line.
- **When a reason is required.** Claim-affecting actions (changing a tier or confidence, adding or removing a receipt) ask for the reason inline, in the view, without a modal.
- **The AnalystLog view** lists entries newest first. It's filterable, and clicking an id selects it.
- **Replayable.** Replaying the log reproduces the trace list, which is how a reviewer checks how a conclusion was reached.

## Claims, receipts and tiers

A claim is a block in a note:

```md
> [!claim derived 0.8] The 76 desk wallets share one fee payer. ^c-12
> [[OBS-014]] [[tx:5h3k…9aQ]]
```

The block carries its tier and its confidence, and the wikilinks are its receipts.

- **Every claim links to its receipts** (txs or observations), and the audit command (`audit.claims`) reports any claim with none, or with a receipt that doesn't resolve.
- **Tiers stay visibly separate everywhere.**
  - Lists group Observed, then Derived, then Hypothesis, never mixed.
  - Each tier has its own EvidenceTag letter and token colour.
  - In the graph, edges are styled by tier: solid, dashed or dotted.
  - The tier-separation test fails any list that mixes them.
- **Publish mode** lists every claim in the draft with its receipts and flags unsupported ones. Nothing about a publish button can hide a gap.

## Why this is the right shape

| Need | How it's met |
|---|---|
| Repeatable | Traces and queries are files you can re-run and diff |
| Auditable | Log entries carry reasons, and claims link to receipts |
| Cost-aware | Estimates come before calls, budgets are enforced |
| Honest about uncertainty | Tiers and confidence are part of every edge and claim |
| Doesn't overclaim | Missing receipts are shown as gaps and block a clean audit |
