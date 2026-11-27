# ADR-014: dependency-cruiser + Biome for boundaries

- **Status:** accepted
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
The layer ladder only holds if CI enforces it.

## Decision
dependency-cruiser rules for layers, no cross-imports between molecules, organisms or viz views, a pure case-model (zod and graphology only) and no cycles. Biome `noRestrictedImports` overrides fence third-party libraries to their packages. `tools/lint-fixtures` proves each rule fails when it should.

## Alternatives considered
Nx module boundaries (needs Nx), eslint-plugin-boundaries (needs ESLint).

## Consequences
Violations fail CI with the rule's name, and the rules themselves are tested.
