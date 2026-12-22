# OperationMap

**Layer:** viz · **Ticket:** BW-06-C16 · **Milestone:** M6

## Purpose

The operation map, ported from the replay's map (09-visualization). It shows the case's wallets, the value that moved between them (**Funds**), and the roles wallets played for each other (**Fee payers**, **Signers**, **Co-signers**). The replay's clock runs along the bottom. A funds link sums every flow between two wallets in one asset, and its arrow points the way the value went. Its line follows its surest flow's tier: solid observed, dashed derived, dotted hypothesis. A role is a quieter, thinner line with no arrow, because it moves nothing (ADR-031), in its own colour: fee payer `--role-payer`, signer `--role-signer`, co-signer `--role-cosigner`, set clear of each other, the tiers, the ember and the map's node and edge colours (BW-06-22).

It is drawn by sigma.js (ADR-009) from the operation projection (BW-06-03), and it reads and writes the shared selection (BW-06-05). A wallet picked here is picked in the graph, the timeline and the Inspector. The replay's map (rugburn-client `map-renderer.ts` and `case-workstation.tsx` at `33d4a49`) is the reference for the layer toggles and their keys, the ghosts of what hasn't happened yet, the comets and their timing, and the dock.

**One clock, shared.** The cursor is the selection store's (BW-06-20), not the map's: playing or stepping here moves the timeline's head, and a click on the timeline moves this clock. Every forward move sends comets, whoever made it.

**The clock never moves a wallet.** A wallet or link the cursor hasn't reached waits as a faint ghost in its place. Play runs one pass of the case in 16 seconds (`REPLAY_MS`), as the replay does. Each flow the cursor crosses sends a comet along its link (the replay engine, BW-06-15). A step, a scrub or a click on the timeline sends one calm dot instead of a streak. Under reduced motion there are no particles: the links whose flows the cursor has just crossed light up instead, so the order still shows.

**Restyled only when something appears.** The comets move every frame, but the canvas's look changes only when the clock reaches a wallet or a link: the look takes the cursor snapped back to the last such moment (`revealStep`), so a whole case plays without restyling sigma between reveals. Under reduced motion the lit trail does the same, changing only when a link joins or leaves it.

Positions are per-view state. Every wallet and link takes part in the layout, whatever the clock or the layers show, so neither the clock nor a layer toggle moves anything. Only wallets without a position are placed (BW-06-08), and only **Re-layout** moves the rest (09-visualization, Spatial continuity). Positions are presentation, never evidence: they are not written to the case.

## Props

| Prop            | Type                | Default             | Notes                                                        |
| --------------- | ------------------- | ------------------- | ------------------------------------------------------------ |
| `index`         | `CaseIndex \| null` | required            | The case's index; `null` while it loads                      |
| `error`         | `string \| null`    | `null`              | Why the case couldn't be read; shown instead of the map      |
| `skin`          | `SigmaSkin`         | required            | `sigmaSkin(theme)` (BW-06-07); a new skin recolours in place |
| `state`         | `OperationMapState` | the view's own      | Layers shown and positions                                   |
| `onStateChange` | `(next) => void`    | –                   | Every change, for the view state store (BW-06-02) to keep    |
| `store`         | `SelectionStore`    | the session's store | The shared selection, hover, time window and replay clock    |
| `layout`        | `LayoutClient`      | a worker client     | Places new wallets; Re-layout runs through it                |
| `hidden`        | `boolean`           | `false`             | Behind another tab: restyles wait until it shows             |
| `className`     | `string`            | –                   | On the root                                                  |

The store's `cursor` is `null` until something moves the clock, and the map then shows the whole case. A cursor outside this case's span is drawn at the nearer end. The shared time window (brushed on the timeline, BW-06-17) hides the links with no flow inside it. The wallets stay.

## States

| State   | Looks like                                                                                   | Story     |
| ------- | -------------------------------------------------------------------------------------------- | --------- |
| default | The map, layer toggles top right, legend and counts bottom left, camera above the clock dock | `Default` |
| loading | "Loading the case…", busy                                                                    | `Loading` |
| empty   | "This case has no wallets yet."                                                              | `Empty`   |
| error   | Why the case couldn't be read, or why the layout failed                                      | `Error`   |

`Replay` shows the clock part-way through, and `Layers` shows the fee payers' layer hidden. `AllStates` shows the four states side by side. The stories use the launch desk's hub and its first 60 transfers. The whole desk (1,826 wallets and 99k flows) belongs to the perf harness (BW-06-16).

## Keyboard

The canvas is one Tab stop, as the replay's map is. The arrow keys move a cursor to the nearest wallet in that direction, and it shows as the hover in every view. Enter selects it (Shift adds, Ctrl or Cmd toggles), and Escape clears the selection. `1` to `4` toggle the layers, as the replay's keys do. `+` and `-` zoom, `F` fits, and `.` focuses the selection. The toolbar and the camera are one Tab stop each, with the arrow keys inside. The clock is a slider: the arrow keys step, Shift steps ten, and Home and End go to the ends (Scrubber, BW-06-C15).

## Accessibility

The root is a group named `Operation map`. The canvas is an `application` with the role description `operation map`. Its name gives the wallet and link counts and the keys. The wallet under the cursor is announced politely: its label and link count. Each layer toggle is a pressed button that names its key, and a layer the case has no links in is disabled. Pointer hover shows a VizTooltip with the wallet's label, links and the day it was first seen.

## Tokens used

`--surface-0`, `--border`, `--border-width`, `--text`, `--text-muted`, `--text-faint`, `--text-sm`, `--text-xs`, `--font-mono`, `--numeric`, `--hover-bg`, `--radius-control`, `--control-md`, `--space-0` to `--space-4`, `--space-half`, `--sidebar-max`, `--z-sticky`, `--focus-width`, `--focus-ring`, `--focus-offset`. The canvas takes its colours from the skin: `--map-node`, `--map-node-selected`, `--map-edge`, `--map-edge-active` (the comets too), `--map-label`, `--ember`, `--evidence-*`, and `--role-payer`, `--role-signer` and `--role-cosigner` for the roles.

## Do / don't

- Do: keep `state` in the view state store, so positions and layers survive a hide, a move or a popout. The clock lives in the selection store and survives them too.
- Don't: re-layout on a clock, layer or filter change. New wallets get a place; the rest stay put.
- Don't: read closeness on the canvas as a relationship. Only links backed by receipts say that.
