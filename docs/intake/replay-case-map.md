# Intake: the replay's case map and clock

- **Tickets:** BW-06-26 to BW-06-28 (ADR-044)
- **Sources:** rugburn-client at `33d4a494e63102994a26e6a3d89f3afa01974691`:
  - `app/casefiles/kylie-2026-001/case/map-renderer.ts` (the canvas renderer);
  - `lib/cases/workstation-view.ts` (the layout and the elastic clock);
  - `app/casefiles/kylie-2026-001/case/case-workstation.tsx` and `.css` (Play and the clock's hatch).
- **Purpose:** The map and the clock Storm chose from the sketches on 2026-12-22, in place of the
  force-layout map.
- **Provenance and licence:** Storm's own work, Apache-2.0 on entry (ADR-024). No third-party code.
  The incumbents studied (Chainalysis Reactor, TRM, Palantir Vertex, Graphistry) and the open-source
  tools (GraphSense, Gephi Lite, dagre) gave ideas only; nothing was copied (ADR-030).
- **Destination:** `packages/viz/src/projections/clock.ts`, `packages/viz/src/views/OperationMap/`.
- **Permitted changes:** Colours come from the skin. Data comes from the operation projection, never
  from the replay's case files. Whatever leaned on KYLIE's hand-written roles is replaced by a rule
  that reads the case's links.

## Changes made

| Replay | Here | Why |
|---|---|---|
| A step's room is `log1p` of its seconds | `log1p` of the step over the case's median step, never under a second | On the launch desk, which trades every few hours, every gap folded and the timeline went flat. KYLIE's median step is a burst's, so it should read as before |
| A wait over 30 minutes is a break | Also over 12 median steps | The same case marked every gap as a break |
| A 0.6 lead before the first move and after the last | None | The clock's ends are the case's first and last moments, which the Scrubber and the time window name |
| `BREAK_SPEED` 7, `REPLAY_MS` 16,000 | The same | |
| Columns come from KYLIE's lanes, written by hand for each wallet | A wallet's column is its first funder's plus one, by the case's dates; undated funds spread along the links | The map has to read a case nobody has laid out yet |
| Money that joins late starts at its lane | It stands one column left of the wallet it paid | The public buying into a pool belongs beside the pool, not at the head of the trail |
| Node kinds (origin, exit hub, terminus) | A job from the wallet's counts in and out, with the rule in words; `unknown` when none fits | Same reason, and a label with no rule behind it isn't evidence |
| Groups are runs of a column under 60 units apart | Six or more wallets with the same job and first funder, drawn as a grid | The same idea without KYLIE's rows |
| Rows as listed | Ordered to cut crossings, then drawn level with what they deal with | Nobody ordered these rows |
| Every wallet has funds | Wallets with none wait in a tray under the map | None may be dropped |
