# ADR-022: I/O adapters live in packages/sources

- **Status:** accepted
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
case-model must stay free of React and the DOM (02-architecture), but the fork's folder machine mixes pure transitions with browser filesystem types and I/O, and FolderSource and ApiSource need browser or network APIs.

## Decision
- case-model keeps the `CaseSource` interface, `FixtureSource` (in memory), the schemas, the graph and the **pure** state machines. A machine takes plain inputs and returns the next state plus effects to run.
- A new package, `packages/sources` (`@burn/sources`), holds adapters that do I/O: the browser folder adapter (M4), `ApiSource` (M11) and `FolderSource` (M16). It may import case-model; case-model never imports it (dependency-cruiser).
- `apps/desktop` keeps `TauriFolderSource`, which uses the same interface.
- `CaseSource` gains `write(path, bytes)` and `rename(from, to)` in M11, with `capabilities.write` so read-only sources can say so.

## Alternatives considered
Allowing DOM types in case-model (breaks workers, Node scripts and tests), or putting adapters in the shell (the shell would own I/O and the boundary gets blurry).

## Consequences
The pure machines and the graph test without a browser. One more package on the ladder, at the same level as viewers and viz.
