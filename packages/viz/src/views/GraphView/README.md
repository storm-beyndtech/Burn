# GraphView

**Layer:** viz · **Ticket:** BW-06-C14 · **Milestone:** M6

## Purpose

The knowledge graph, Obsidian-style (09-visualization): the whole index (**Global**), or the neighbourhood of the selection 1 to 3 rings deep (**Local**). It has filters by node kind, link kind, tier and minimum confidence, colour groups (`kind:`, `id:`, `label:`, or `part:` for the part a case gives a wallet, ADR-046), a legend and the shared camera. Links are drawn by tier: solid observed, dashed derived, dotted hypothesis.

The shape should show before any name does (BW-06-38). Nodes are sized by their links, so hubs stand out. Wallets have their job's colour, as on the map, and a transaction has the colour of the wallet it hangs from, so a burst is one colour (BW-06-46). Money is the ember, and so is a wallet with money both ways and no single job. Another observed link has the job colour of the wallet it is about, green for money in and purple where it gathers or stops, and is neutral otherwise (BW-06-41). They are quieter the more of them there are; derived and hypothesis links keep their tier's colour. A hovered node keeps its own colour while the rest goes quiet. A node of more than 40 links lights one for each node it deals with, thinner and at half strength: all of them on top of each other were beams of ember (BW-06-58).

Every case is laid out one way, at every size (BW-06-45, `backbone.ts`). Each node hangs from one other: the least busy of the nodes busier than itself, by money first, then what was signed, then paperwork. Bridges then join the bursts, so each part of the case is one tree, and closeness says only which hub a node was drawn beside. The other links are faint. Past 4,000 links (`DENSE_LINKS`) they aren't drawn until a node of theirs is hovered or picked, and a line top left says so.

Names fit the room there is (BW-06-48, `names.ts`). The busiest nodes in sight are tried first: whole where nothing is near, cut to ten characters where there is less room, and left out where the name would lie on another, or cover a dot about as large as its own. Each stands on a plate of `--surface-0`, so no link shows between its letters (BW-06-54). Zoomed out there are a few short ones; closer in there are more, and they are whole. While a node is hovered only it and its neighbours have names, and its own is always whole. Past 2,000 nodes only the largest can have one.

Links are given to sigma each beside the others of its busier end (`besideTheirHub`). It draws each unbroken run of lifted links in one call, and a hub's links scattered over the list cost a call each at every frame (BW-06-47).

It is drawn by sigma.js (ADR-009) from the graph projection (BW-06-10), and it reads and writes the shared selection (BW-06-05). A wallet picked here is picked in the map, the timeline and the Inspector. The replay's map (rugburn-client `map-renderer.ts` and `case-workstation.tsx` at `33d4a49`) is the reference for the toolbar, the Fit key, the quiet edges and the keyboard cursor.

Positions are per-view state. A case with no positions yet gets the full layout, as Re-layout does. After that only nodes without a position are placed (the layout worker, BW-06-08), and only a drag and **Re-layout** move the rest. Dragging a node runs the layout's own forces on what is near (BW-06-47): a burst trails its hub and closes round it, bursts across a bridge lean after it, what is in the way makes room, and the rest stays exactly where it was. Dragging one of several selected nodes takes them all. Nothing recentres on a selection; **Focus** does that when asked (09-visualization, Spatial continuity). Positions are presentation, never evidence: they are not written to the case.

Money no signature backs is reported, not proved (ADR-031, amendment 12): the ember, fainter and in short dashes, with its own line in the key and its own filter, and a line top left counts it. The number of nodes and links waits in the key: only what the drawing alone would hide is written on the graph (BW-06-53).

## Props

| Prop            | Type                | Default             | Notes                                                        |
| --------------- | ------------------- | ------------------- | ------------------------------------------------------------ |
| `index`         | `CaseIndex \| null` | required            | The case's index; `null` while it loads                      |
| `error`         | `string \| null`    | `null`              | Why the case couldn't be read; shown instead of the graph    |
| `skin`          | `SigmaSkin`         | required            | `sigmaSkin(theme)` (BW-06-07); a new skin recolours in place |
| `state`         | `GraphViewState`    | the view's own      | Mode, depth, filters, colour groups, positions, panel open   |
| `onStateChange` | `(next) => void`    | –                   | Every change, for the view state store (BW-06-02) to keep    |
| `store`         | `SelectionStore`    | the session's store | The shared selection, hover and time window                  |
| `layout`        | `LayoutClient`      | a worker client     | Places new nodes; Re-layout runs through it                  |
| `hidden`        | `boolean`           | `false`             | Behind another tab: restyles wait until it shows             |
| `className`     | `string`            | –                   | On the root                                                  |

The shared time window (brushed on the timeline) filters the links when the view has no window of its own.

In the global graph a filter hides items rather than dropping them, and a theme switch repaints them from a palette, so both show within 100ms at 20,000 nodes and 60,000 links (BW-06-29, [SigmaStage](../../parts/SigmaStage/README.md)). Labels in the space a filter frees follow a moment later.

## States

| State   | Looks like                                                                                                        | Story     |
| ------- | ----------------------------------------------------------------------------------------------------------------- | --------- |
| default | The graph, toolbar top right with the key and counts behind a button, camera bottom right                         | `Default` |
| loading | "Loading the case…", busy                                                                                         | `Loading` |
| empty   | Local with nothing selected: a prompt and "Show the whole graph". Filters that match nothing: "Clear the filters" | `Empty`   |
| error   | Why the case couldn't be read, or why the layout failed                                                           | `Error`   |

`Filters` shows the panel open with a colour group; `AllStates` shows the four side by side.

## Keyboard

The canvas is one Tab stop, as the replay's map is. The arrow keys move a cursor to the nearest node in that direction, and it shows as the hover in every view; Enter selects it (Shift adds, Ctrl or Cmd toggles); Escape clears the selection. `+` and `-` zoom, `F` fits, `.` focuses the selection. The toolbar and the camera are one Tab stop each, with the arrow keys inside.

## Accessibility

The root is a group named `Graph`. The canvas is an `application` with the role description `graph`, and its name gives the node and link counts and the keys. The node under the cursor is announced politely: its label, kind and link count. Pointer hover shows a VizTooltip with the kind, label, links and depth.

## Tokens used

`--surface-0`, `--surface-1`, `--border`, `--border-width`, `--text`, `--text-muted`, `--text-faint`, `--text-sm`, `--text-xs`, `--font-mono`, `--ember`, `--hover-bg`, `--radius-control`, `--control-md`, `--space-0` to `--space-4`, `--space-half`, `--sidebar-min`, `--z-sticky`, `--focus-width`, `--focus-ring`, `--focus-offset`, `--motion-panel`, `--ease`. The canvas takes its colours from the skin: `--map-node`, `--map-edge`, `--map-edge-active`, `--map-label`, `--job-*`, `--kind-*`, `--evidence-*` and `--viz-group-*`.

## Do / don't

- Do: keep `state` in the view state store, so positions, filters and groups survive a hide, a move or a popout.
- Don't: re-layout on a filter, depth or time change. New nodes get a place; the rest stay put.
- Don't: read closeness on the canvas as a relationship. Only links backed by receipts say that.
