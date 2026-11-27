# ADR-003: dockview for the dock, react-resizable-panels for the frame

- **Status:** partly superseded by [ADR-018](ADR-018-fluid-layout.md) (dockview now holds the whole workspace; react-resizable-panels is removed)
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
IDE tabs need split, drag between groups, float, pop-out and serialisable layout.

## Decision
dockview-react (MIT, v8.x, zero deps) in the Dock region only. The fixed outer frame uses react-resizable-panels. We never use `dockview-enterprise` (proprietary).

## Alternatives considered
FlexLayout (fine, less active), golden-layout (dated), building our own (months of edge cases).

## Consequences
Layout JSON gives us per-case restore and work modes for free. We own its look through `skins/dockview.css`.
