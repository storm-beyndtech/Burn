# ADR-019: A typed knowledge-graph index in case-model from M4

- **Status:** accepted
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
Backlinks, the graph view, the operation map, pivots and audits all need the same relationships. Built separately, they'd disagree. Storm wants an Obsidian-like knowledge graph as core architecture, not a late feature.

## Decision
`packages/case-model/src/graph`: a graphology `MultiDirectedGraph` built in a worker. Node kinds: note, wallet, token, tx, program, observation, hypothesis, receipt, claim, unresolved. Edge kinds: wikilink, funds, pays-fee-for, signs, cosigns, cites, supports, contradicts, derived-from (amended 2026-12-17: `signs-for` is split into the payer, signer and cosigner roles, ADR-031; 2026-12-22: `launches` is added, ADR-045). Every edge has confidence, tier, first/last seen, and a source position. Extractors are pure, updates come incrementally from `CaseSource.watch()`, and a query API offers neighbours, path, byKind, search, backlinks, unresolved and subscribe. GraphView and OperationMap are projections of it, with one shared selection. There are budgets for build, incremental update, query and memory, measured in CI.

## Alternatives considered
A link index for notes only (the previous plan; misses entities and evidence), a graph database such as SQLite with recursive queries or an embedded graph DB (heavier, and harder in the browser and workers), separate stores per view (they drift apart).

## Consequences
One source of truth for relationships, testable without a browser, and every new view is just a projection. The index is rebuilt rather than persisted for now. If cases outgrow the memory budget, we'd add an on-disk cache keyed by file hash.
