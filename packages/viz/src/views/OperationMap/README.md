# OperationMap

**Layer:** viz · **Ticket:** BW-06-C16 · **Milestone:** M6

## Purpose

The case map (ADR-044): who did which job, and where the money went. Wallets stand in columns by how many steps money took to reach them, so the map reads left to right. It is drawn on a 2D canvas, ported from the replay's map (rugburn-client `map-renderer.ts` at `33d4a49`; the changes are in `docs/intake/replay-case-map.md`), with its links in WebGL on a second canvas under it (`links.ts`, BW-06-44).

It reads and writes the shared selection (BW-06-05). A wallet picked here is picked in the graph, the timeline and the Inspector.

**Where a wallet stands** (`columns.ts`). One column right of the wallet that first funded it, by date. The layout is computed, not simulated: the same case gives the same map. Six or more wallets with the same job and first funder stand together as a crowd. Wallets with no funds on record wait in a tray below.

**Unless the case says** (ADR-046). A case can give a wallet a stage, and then the stages are the columns, each named by the busiest parts in it: the first alone where the columns are close, and always inside the panel. No crowd is folded, the columns spread further, and a part that few wallets play has its names first. `stagedPlaces(index)` gives the same places to a view that wants to start from them.

**What it did** (`projections/jobs.ts`, shared with the graph). Money in, pays out, passes on, collects, end of the trail, or unknown, from the number of wallets it received from and paid. A job is derived, never observed: the tooltip gives the rule that chose it, in words.

| Mark                  | Means                                |
| --------------------- | ------------------------------------ |
| Filled disc           | Money in, or the end of the trail    |
| Filled square         | Collects                             |
| Ring                  | Passes on, or pays out               |
| Dashed ring           | No single job fits                   |
| Small dots, a capsule | A crowd, which says its size and job |

**Colour says the job** (BW-06-36). Money on record is the ember. The marks and crowds it runs through have their job's colour: green for money in, the ember and its tint for passing on and paying out, purple for collecting and the end of the trail. A job no rule fits stays neutral. **Size says how busy a wallet is**: how many others it deals with.

**What a link looks like.** Observed funds are solid, derived dashed, hypothesis dotted. Money no signature backs is **reported** (ADR-031, amendment 12): it keeps the ember, fainter and in short dashes, and a line top left counts it. A ribbon seen from afar is only fainter: there dashes would break up the shape of the case. A link is reported only when none of its transfers names a transaction. A role (fee payer, signer, co-signer) is a ribbon in its own colour, and moves nothing (ADR-031). Money reads left to right, so only a link that runs back, or one that is lit, has an arrowhead.

**Dust** is a layer of its own (ADR-046), on at first: grey, thin, never summed with money, and no part of a wallet's job.

**Two levels of detail**, cross-faded by zoom (`renderer.ts`). Close up, every wallet and every link. Further out, a crowd is one capsule and the links between two blocks one ribbon, as wide as the number it carries so far. A case with more than 3,000 funds links has ribbons at every zoom, and single lines only for what is lit. Past 160 funds ribbons (`RIBBONS_PLAIN`) only each block's widest way in and widest way out are drawn in full. The rest are threads behind them, and all of them thin out as the columns draw together (BW-06-49). Clicking a capsule zooms to its wallets. Names follow the zoom too: a few from far off, the rest as there is room. One that would reach further than the next column says less: `40 wallets · bring money in`, then `40 wallets`, then `40` (BW-06-48). What is hovered or picked keeps its whole name. Each name stands on a plate of `--surface-0`, words in the UI font and addresses in mono, so no line shows between its letters. While a path is lit only what is on it has a name; a crowd's name never covers a line, and a heading gives way to a wallet that slides under it (BW-06-54).

**A selected wallet lights its trail** (`trace.ts`): where its money could have come from and gone on to. The dates count: a payment made before the money arrived isn't on the trail. It says money could have run this way, not that the same money did. Past 2,000 links it lights only the wallet's own, and a line top left says so. Small off-white dots (`--map-current`) run along what is lit for a few seconds, the way the money went (BW-06-49). They are as thin as the replay's, thinner close up than on the ribbons, and fewer from afar. They run at one pace on screen however close the zoom, and are fainter the more paths are lit (BW-06-52). A trail between more than 40 pairs of wallets softens and narrows the more there are, so a busy wallet isn't a block of ember; one of 40 or fewer is drawn in full (BW-06-59). Flames are the replay's: a comet has a yellow tip that cools to the ember.

**One clock, shared.** The cursor is the selection store's (BW-06-20). What it hasn't reached waits as a ghost in its place, so the clock never moves a wallet. A link with no date is always shown, and a line top left counts them. A case with nothing dated shows no clock at all, and the drawing takes its row (BW-08-08). Play runs one pass of the elastic clock (BW-06-26) in 16 seconds, inside the shared time window when there is one, and crosses a folded wait seven times faster. Each flow it crosses sends a comet along its link, and a wallet reached for the first time gets a ring. A step, or a click on the timeline, sends one calm dot instead. Under reduced motion the links just crossed light up, without particles.

**It draws only when something changed** (`useCaseCanvas.ts`). A still map paints nothing. The dots along a trail rest after four seconds. They move on a canvas of their own, between the links and the wallets, so while they run the map isn't drawn again (BW-06-52).

**Its links are drawn in WebGL.** As 2D paths, the launch desk's 2,250 took an integrated GPU hundreds of milliseconds a frame. The renderer still decides every link's look and order, and `links.ts` only draws them: links of one look don't add up where they cross, as with one path, and each look lies over those before it. Without WebGL, or while its context is lost, the same links go on the 2D canvas.

**It can be rearranged by hand.** Dragging a wallet moves it, dragging one of several picked wallets moves them all, and dragging a capsule moves its crowd. The empty canvas pans. Dragging is by pointer only.

Positions are per-view state. A new wallet gets a place and the rest stay put; only a drag and **Re-layout** move them (09-visualization, Spatial continuity), and it is off while every wallet stands where the layout puts it. Positions are presentation, never evidence: they are not written to the case.

## Props

| Prop            | Type                | Default             | Notes                                                        |
| --------------- | ------------------- | ------------------- | ------------------------------------------------------------ |
| `index`         | `CaseIndex \| null` | required            | The case's index; `null` while it loads                      |
| `error`         | `string \| null`    | `null`              | Why the case couldn't be read; shown instead of the map      |
| `skin`          | `SigmaSkin`         | required            | `sigmaSkin(theme)` (BW-06-07); a new skin recolours in place |
| `state`         | `OperationMapState` | the view's own      | Layers shown (funds alone at first) and positions            |
| `onStateChange` | `(next) => void`    | –                   | Every change, for the view state store (BW-06-02) to keep    |
| `store`         | `SelectionStore`    | the session's store | The shared selection, hover, time window and replay clock    |
| `hidden`        | `boolean`           | `false`             | Behind another tab: nothing is drawn until it shows          |
| `className`     | `string`            | –                   | On the root                                                  |

The store's `cursor` is `null` until something moves the clock, and the map then shows the whole case. A cursor outside this case's span is drawn at the nearer end. The shared time window (brushed on the timeline, BW-06-17) hides the links with no flow inside it. The wallets stay.

## States

| State   | Looks like                                                                                                                                                                                                   | Story     |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| default | The map with nothing written over it but what the drawing would hide; the key, the counts, the trail's reach and the layer toggles open from the top right (BW-06-50, BW-06-62); camera above the clock dock | `Default` |
| loading | "Loading the case…", busy                                                                                                                                                                                    | `Loading` |
| empty   | "This case has no wallets yet."                                                                                                                                                                              | `Empty`   |
| error   | Why the case couldn't be read, or why the layout failed                                                                                                                                                      | `Error`   |

The stories use the promoter case of ADR-044's sketches, all synthetic. `Trail` selects the collector, `Replay` stops the clock when the buyers have been funded, `Bundled` is a small panel where each crowd is a capsule, and `Layers` shows the launch desk's hub with its fee payers. `AllStates` shows the four states side by side. The whole desk (1,826 wallets and 99k flows) belongs to the perf harness (BW-06-16).

## Keyboard

The canvas is one Tab stop, as the replay's map is. The arrow keys move a cursor to the nearest wallet in that direction, and it shows as the hover in every view. Enter selects it (Shift adds, Ctrl or Cmd toggles), or opens the capsule it is on, and Escape clears the selection. `1` to `5` toggle the layers, as the replay's keys do. `+` and `-` zoom, `F` fits, and `.` focuses the selection. The toolbar and the camera are one Tab stop each, with the arrow keys inside. The clock is a slider: the arrow keys step, Shift steps ten, and Home and End go to the ends (Scrubber, BW-06-C15).

## Accessibility

The root is a group named `Operation map`. The canvas is an `application` with the role description `operation map`. Its name gives the wallet and link counts and the keys. The wallet under the cursor is announced politely: its label, its job and the rule. A capsule says its size and job. The layer toggles are a group in the key, named Links shown; each is a pressed button that names its key. A layer the case has no links in has no toggle, and a case with one layer has none at all. **Key** opens the legend under the toolbar. Pointer hover shows a VizTooltip with the wallet's label, its job, the rule and the day it was first seen.

## Tokens used

`--surface-0`, `--border`, `--border-width`, `--text`, `--text-muted`, `--text-faint`, `--text-sm`, `--text-xs`, `--font-mono`, `--numeric`, `--hover-bg`, `--radius-control`, `--control-md`, `--space-0` to `--space-4`, `--space-half`, `--sidebar-max`, `--z-sticky`, `--focus-width`, `--focus-ring`, `--focus-offset`. The canvas takes its colours from the skin: `--map-node`, `--map-label`, `--map-edge-active` (money, the comets and the rings), `--job-*`, `--evidence-derived`, `--evidence-hypothesis`, `--surface-0`, and `--role-payer`, `--role-signer` and `--role-cosigner` for the roles.

## Do / don't

- Do: keep `state` in the view state store, so positions and layers survive a hide, a move or a popout. The clock lives in the selection store and survives them too.
- Don't: re-layout on a clock, layer or filter change. New wallets get a place; the rest stay put.
- Don't: read closeness on the canvas as a relationship. Only links backed by receipts say that.
