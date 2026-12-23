# ADR-009: sigma.js + graphology for the map

- **Status:** accepted; the map moved to its own canvas (ADR-044), sigma.js stays for GraphView; ForceAtlas2 replaced (2026-12-24, below)
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
The operation map must stay smooth at 5k nodes and 20k edges, with replay.

## Decision
sigma.js (WebGL) on a graphology graph, with ForceAtlas2 in a worker and positions cached per case.

## Alternatives considered
Cytoscape (canvas, slower at this size), d3-force on SVG (too slow), react-force-graph (less control).

## Consequences
Already used in the preview, MIT, fast. Styling goes through `skins/sigma.ts`.

## Amended 2026-12-24: Burn's own forces
Storm found the graph stiff: a small case came out as a ball, a large one as trees, and a drag followed rules of its own. ForceAtlas2 can't be run a step at a time on a few nodes, so a drag could never act like the layout. One small set of forces (`packages/viz/src/layout/forces.ts`: springs, a push that fades with distance, and room for each node) now does both, at every size (BW-06-45, BW-06-47). It is the textbook method (Barnes and Hut's tree for the push), written here, with no new library; `graphology-layout-forceatlas2` is removed. It still runs in a worker, and positions are still cached per case.
