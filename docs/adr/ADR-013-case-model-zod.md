# ADR-013: Framework-free case model with zod and CaseSource

- **Status:** accepted
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
Case data must load from fixtures, folders, desktop and the API, and run in workers and tests.

## Decision
`packages/case-model` is plain TS + zod, with no React or DOM. All I/O goes through `CaseSource { list, read, watch }` (plus `write` and `rename` from M11), and one contract test suite runs against every source. Adapters that do the I/O live in `packages/sources` (ADR-022).

## Alternatives considered
Putting models inside UI packages (couples UI to data), io-ts or valibot (fine, but zod is better known).

## Consequences
Testable without a browser. A new source is one file that passes the contract suite.
