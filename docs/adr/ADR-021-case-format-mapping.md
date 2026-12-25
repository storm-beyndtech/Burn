# ADR-021: Case-format mapping and the new case types

- **Status:** accepted
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
`BURN-CASE-FORMAT.md` (from the fork) defines prepared-case v2: a manifest with checksums, source folders, records and claims with citations. The workstation needs more types than that file defines (entities, hypotheses, notes, agent runs, graph nodes and edges), and M4's schemas must not silently invent format rules.

## Decision
- **Prepared-case v2 stays the import format.** `importPreparedCaseV2()` in case-model converts a v2 case into the new types. Checksums, citations and source-folder guarantees must survive the import (tested).
- **Mapped from v2:** the v2 manifest becomes `Case` (id, title, revision, checksum, sourceFolders); v2 records become `Observation`; v2 claims become `Claim`, and each citation of a claim becomes one `Citation` linking the claim to the cited observation, kept as `missing` when the case doesn't hold that record (amended 2026-12-17 in BW-04-21: the link was named `Receipt`; ADR-031 keeps "receipt" for ADR-025's chain read). (Amended 2026-12-11 in BW-04-02: v2 citations live on claims, not records, and a review is bound to the evidence revision, so `revision` can't be dropped. v2 has no title or source folders; the import sets the title to the id and the source folders to none.) The field-by-field table is written from the real file into `docs/intake/case-format.md` during M4 (BW-04-02), and any v2 field with no home is listed there, never dropped quietly.
- **New types (not in v2), defined here:**
  - `Entity`: `{ id, kind: 'wallet'|'token'|'tx'|'program', address, label?, firstSeen?, lastSeen? }`. Addresses are base58; amounts are bigint lamports. (Amended by ADR-028: on EVM chains addresses are 0x hex and amounts are bigint wei; every amount carries its chain and asset.)
  - `Hypothesis`: `{ id, text, status: 'open'|'weakened'|'closed', confidence (0–1, or 'high'|'medium'|'low'), supports: id[], contradicts: id[] }`. (Amended 2026-12-14 by ADR-031: the statuses follow the replay, where evidence weakens a hypothesis or closes it, and confidence words are kept as written.)
  - `Note`: `{ path, title, body (Markdown), frontmatter }`. Wikilinks and claim blocks are parsed out by extractors, not stored twice.
  - `AgentRun`: one line of `agent-runs.jsonl`: `{ id, agent, request, startedAt, endedAt, credits, result: 'ok'|'error'|'cancelled', outputs: path[] }`. (Amended 2026-12-24 in BW-10-01: one line is now one tool call, as ADR-026 needs: `{ id, run, tool, start, end, cost: { credits, usd|null }, result: 'ok'|'cached'|'error'|'timeout'|'refused', reason?, receipts: digest[], producedIds: id[], request, response? }`. `reason` is required for the last three results. No case had been written in the first shape.)
  - Graph `Node` and `Edge`: as in 02-architecture ("The knowledge graph"), with node kinds including `unresolved`, and every edge carrying `confidence`, `tier`, `firstSeen`, `lastSeen` and `source`.
- New files from analyst work follow ADR-020.

## Alternatives considered
Extending prepared-case v2 in place (would break the fork's published guarantees), or defining types only in code (contributors couldn't review the contract).

## Consequences
One documented path from old cases to the new model. Changing a type means changing this ADR and the schema together.

## Amended by ADR-042 (2026-12-18)
A new type, `Receipt`: one chain read (ADR-025), stored in `receipts/<digest>.json`. Its fields and the rules beside them are in ADR-042.
