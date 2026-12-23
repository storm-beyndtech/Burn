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
| Hundreds of arcs filled in one path | Dots drawn once and stamped, for comets and for a crowd's wallets | The path took the GPU 100ms a frame on the launch desk |
| A comet follows its own edge until the map bundles | On a case with over 3,000 funds links it always rides the ribbon | Single lines aren't drawn there, and 2,400 stamps a frame took replay to 33ms |
| A ribbon has its full width from its first move | Its width is how many links the clock has reached | The width is a count, so it shouldn't say more than has happened |
| A trace follows every link both ways | Only in an order the dates allow, and never past 2,000 links | Money can't leave before it arrives |
| Dots run along a trace while it's selected | They rest after four seconds | A still map paints nothing |
| Node marks by hand-written kind | Marks by job, on lone wallets only | Same rule as the jobs |
| Labels to one side by kind | Under the mark, or the nearest free side; left out where none is | No kinds to choose by |
| No column heads, no arrowheads | "Start", "1 step" and so on; arrowheads on links that run back or are lit | The columns need naming, and a link running left would read as running right |
| Wheel zoom jumps | It glides to where it's going, about the pointer | Storm found the map jerky |
| Fit once | Fits again on resize until the analyst moves the camera | The panel often opens small and grows |
| Money, marks and capsules in the ember | Money stays the ember; marks and capsules have the colour of their job (BW-06-36, BW-06-37) | With everything in one colour the jobs couldn't be told apart from a distance |
| Wallets stay where they are drawn | A wallet or a crowd drags, and Re-layout puts it back | Tracing by hand needs room made by hand |
| Marks of one size | Sized by how many wallets they deal with | The busy wallets are the shape of a case |
| Every name that fits | A few from far off, more with zoom | Storm found the labels messy |
| Legend always open | Behind a Key button | It stood over the map |
