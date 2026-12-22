# ADR-009: sigma.js + graphology for the map

- **Status:** accepted; the map moved to its own canvas (ADR-044), sigma.js stays for GraphView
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
