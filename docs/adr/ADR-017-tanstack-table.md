# ADR-017: TanStack Table + Virtual for tables

- **Status:** accepted. ADR-049 (proposed) would supersede it
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
CSVs and entity lists reach 10k+ rows with sort and resize.

## Decision
@tanstack/react-table (headless) + @tanstack/react-virtual inside `ui/organisms/DataTable`.

## Alternatives considered
AG Grid (enterprise features are commercial; heavy), react-data-grid (fine, less headless).

## Consequences
Headless means the look comes from our tokens, and virtualisation meets the scroll budget.
