# ADR-011: zustand for the shared selection store

- **Status:** accepted
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
Many views must read and write one selection and time window without importing each other.

## Decision
One zustand store in `viz/store/selection.ts` with selectors. Shell layout state also uses zustand.

## Alternatives considered
React context (re-renders everything), Redux Toolkit (more ceremony), Jotai (fine; atoms spread state around).

## Consequences
Tiny, works outside React (workers, sigma callbacks), easy to test.
