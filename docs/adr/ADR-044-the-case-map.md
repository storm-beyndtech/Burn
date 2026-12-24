# ADR-044: The case map draws on the replay's canvas, and a case opens on it

- **Status:** accepted 2026-12-22, amended 2026-12-23 (links in WebGL)
- **Date:** 2026-12-22
- **Deciders:** Storm (Victor Nwachukwu)

## Context
M6 built the operation map on sigma.js with a force layout (ADR-009). It matched the replay's colours and clock but not its picture. A force layout puts wallets wherever the springs settle, so position says nothing, and the map read as a star of identical dots. Storm rejected it on 2026-12-22, for the look and for the jerky replay: 50ms a frame on the whole launch desk against a 33ms budget, after BW-06-25 had already cut it from 383ms.

The replay's map works because of its layout and how little it draws. Wallets stand in columns in the order the money reached them. Crowds become capsules and their links ribbons. Labels go only where they fit. Its renderer is 533 lines of our own 2D canvas code.

09-visualization said the graph is what Burn shows first, and not to port the replay's renderer as a second engine. Storm compared five sketches of one made-up case (network graph, case map, clock, campaign, proof) and changed both rules.

## Decision
- **OperationMap draws on a 2D canvas, ported from the replay's `map-renderer.ts`.** sigma.js keeps GraphView. No library is added.
- **Position means something.** A wallet's column is how many steps money took to reach it, by first dated funds. Links the case gives one moment, or only the same day, go in the order money can run, so a wallet they pay stands before what it paid in turn. Its row is chosen so links cross little. The layout is computed, not simulated: the same case always gives the same map.
- **Every job shows its rule.** The map names a wallet's job (money in, passes on, pays out, collects, end of the trail, unknown) from its links alone, by a rule the reader can see. A job is derived, never observed, and "unknown" is a job.
- **A case opens on the map.** The graph stays one tab away, for exploring and for showing what supports a claim.
- **One elastic clock.** Long waits fold and busy seconds open up, on the map and the timeline alike.
- **A new view needs a question the others can't answer.** Each view in 09-visualization names its question. When a case can't be read in any of them, that case is the reason for the next view.

## Alternatives considered
- **Lanes on sigma:** the layout would carry over, but capsules, ribbons and the cross-fade between them would each be a custom WebGL program, and a theme switch re-evaluates every item (341ms on the launch desk).
- **Keep the force layout and restyle it:** it stays a hairball with better colours.
- **3D:** depth hides nodes behind nodes, and a printed page or a report has none.

## Consequences
- **Easier:** the map can be read aloud and is the same on every open. A theme switch is one redraw. The layout needs no worker.
- **Harder:** two renderers to keep, so the map takes its colours from the same skin and shares the selection, the clock and the camera controls. Hit testing is ours.
- **To watch:** a wrong job makes a convincing wrong picture, so jobs stay derived and will need an analyst's override. Cases without dates have no order to show: their wallets go by links alone, and the map says so.
- **Since then (2026-12-23):** money is the ember, marks and crowds have the colour of their job, and the analyst can drag them (BW-06-36, BW-06-37; 09-visualization).
- **Amends:** ADR-009 (sigma.js is the graph's renderer, no longer the map's) and 09-visualization's "The replay is the reference" and view table; 01-vision's "first thing you see".

## Amendment, accepted 2026-12-23: the links are drawn in WebGL
The replay draws a few hundred links. The launch desk, as the app opens it, draws about 2,250 single ones, again on every frame of a zoom, a pan, a hover or Play. On an integrated GPU (Intel Iris Xe, on battery), 2,250 made-up long curves took 390ms a frame to finish on the 2D canvas, 562ms on a 2D canvas kept on the CPU, and 8.5ms in WebGL. A frame has 16.7ms.

- The map's links move to a WebGL canvas under the 2D one. Wallets, crowds, names, arrowheads, sparks and the clock stay on the 2D canvas.
- The picture stays the same: colours, tier dashes, widths, and overlapping links that don't add up to a brighter one.
- No library is added: it is a small program of our own.
- Where WebGL isn't available, the links are drawn in 2D as before.
- **It costs** two canvases to keep in step on every frame, and a lost WebGL context to handle.
- **Considered instead:** moving a bitmap of the links with the camera, which blurs while zooming and leaves Play and focus slow; and drawing ribbons sooner, which hides links an analyst wants to see close up.
