# ADR-020: Analyst work is plain files in the case folder

- **Status:** accepted
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
Pivots, queries, traces, logs and claims must be repeatable, reviewable and safe to diff in git.

## Decision
`queries/*.json`, `traces/*.json`, an append-only `analyst-log.jsonl`, `agent-runs.jsonl`, and claim blocks in Markdown (`> [!claim tier confidence] … ^id` with wikilink receipts). All are validated by zod schemas in case-model and indexed into the knowledge graph. They're written through `CaseSource.write` and `rename`, added in M11 (BW-11-02, ADR-022); read-only sources report `capabilities.write: false`.

## Alternatives considered
A local database (opaque to git and review), app-only state (lost between machines).

## Consequences
Everything an analyst did can be reviewed in a PR and replayed. It needs schema versioning for each file type, which the same migration pattern covers.

## Amended by ADR-042 (2026-12-18)
A case folder also holds `receipts/`: each chain read as `<digest>.json` beside `<digest>.response.json`, the response bytes as fetched. `burn fetch` writes them; analysts never edit them.

## Amended in BW-10-03 (2026-12-24)
A case folder also holds `proposals/<id>.json`: one finding an agent left for a person to accept or reject (ADR-026). Its fields are `{ version: 1, id, run, tier: 'derived'|'hypothesis', statement, confidence (0–1), subjects: address[], receipts: digest[], createdAt }`. It cites at least one receipt. The harness writes a proposal once and never changes it.

What a person decides goes in `proposals/<id>.review.json`: `{ version: 1, proposal, run, decision: 'accepted'|'rejected', at, reason|null, record|null }`. The app writes it, once. An accepted proposal also becomes the note `findings/<id>.md`, which `record` names, with its `run`. A derived one is a claim block that cites its transactions; a hypothesis is an open hypothesis record. Neither is an observation, because an observation is only read from the chain (ADR-031). A proposal can only be accepted while the case holds every receipt it cites.
