# SigmaStage

**Layer:** viz · **Tickets:** BW-06-21, BW-06-23, BW-06-24, BW-06-25, BW-06-29 · **Milestone:** M6

## Purpose

GraphView's sigma plumbing, in one hook, so the view keeps only what it draws: its scene, its look and its own overlays. OperationMap used it too until BW-06-28 gave the case map its own canvas.

- sigma starts once the scene has nodes, so its first fit holds every node, and once the label font has loaded, since sigma rasterises labels the first time it draws them. It starts once per view, and the view's unmount kills it.
- The graphology graph follows the scene in place: what left is dropped, what changed gets its new attributes, what came is added, and what didn't change is left alone, so sigma redoes only the items that changed. sigma never starts over, so nothing jumps (09-visualization, Spatial continuity).
- Styles are declarations, never functions (BW-06-25). sigma counts a function as reading the graph's state, so it would re-run it for every item at each pan, zoom, hover or clock tick. A view binds its styles to the items' attributes and to flags (`whenFlag`), and the stage gives sigma an item's flags only when they change, so a hover or a selection redoes only the items it touches. New styles are installed whole and redo everything.
- A theme switch redoes no node or link (BW-06-29). Their colours are codes, places in a palette (`createPalette`) that the shaders look up in a uniform, so new colours show at the next draw. Labels keep their colour in sigma, so `repaint` reads those on screen again in the same frame and the rest a slice a frame after.
- A filter drops and adds nothing (BW-06-29). A scene names the `whole` it is a part of, and while the next one names the same whole, the items it leaves out stay in sigma, hidden by a mask: a byte an item, in a texture the palette's layers look the item up in by its slot. So hiding or showing thousands of items is one write and one draw. sigma reads again only the nodes whose look changed, and the labels on screen that go; the other labels settle once the filters rest (`SETTLE_MS`, then a slice a frame). The keyboard cursor, Fit, Focus and the pointer pass over what is hidden. A scene of another whole, or of none, drops what it leaves out, as above. This needs a `palette`.
- A change that replaces most of the scene, such as the global graph giving way to a local one, reaches sigma in one pass (BW-06-24). sigma redoes each added or dropped item as it happens, which took the local view three seconds to open on 20,000 nodes; instead the stage pins the extent sigma framed the graph with, lets go of the graph, fills it again and takes the graph back, so sigma draws once and nothing moves on screen. Smaller changes go item by item.
- A paused stage (the view behind another tab) holds new styles and flags and applies those in force when it shows, so a hover or a selection in another view costs a hidden canvas nothing.
- The pointer reads and writes the shared selection (BW-06-05): a click selects (Shift adds, Ctrl or Cmd toggles), the empty canvas clears, hover lights the node in every view and places the tooltip.
- The keyboard cursor, as the replay's map has it: the arrows move between nodes on screen, Enter selects the cursor, Escape clears the selection, and the camera's keys (BW-06-09) zoom, fit and focus.
- The camera actions do nothing until sigma has started.

## Parts

| Export                                  | What it is                                                                                                                                                                                                                                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `useSigmaStage(options)`                | The hook. Options: `scene` (nodes with `id`, `x`, `y`; edges with `id`, `from`, `to`; optionally the `whole` it is part of, whose edges keep their attributes; null draws nothing), `styles`, `palette`, `colours`, `nodeFlags`, `edgeFlags`, `primitives`, `skin`, `store`, `describe(id)`, `paused`. |
| `SigmaStage`                            | What it returns: `graph`, `container` and `spoken` refs, `renderer`, `ready`, `tip`, `camera`, and `onKey(event)`, which returns whether it handled the key.                                                                                                                                           |
| `syncGraph(graph, scene, onePass?)`     | Brings a graph in step with a scene in place, by node and edge id, leaving unchanged items alone; a change past `ONE_PASS_CHANGES` goes through `onePass`. Returns what left, or that it went in one pass.                                                                                             |
| `inOnePass(sigma, graph, apply)`        | Applies a change with sigma let go of the graph and its extent pinned, so sigma draws the result once.                                                                                                                                                                                                 |
| `ONE_PASS_CHANGES`                      | 2,000: at least this many changed items, and more than stay, and the change goes in one pass.                                                                                                                                                                                                          |
| `createPalette(colours)`                | A palette: `code(name)` for styles, `labels` for `labelColor`, `nodeLayer`, `edgeLayer` and their variables for the primitives, `nodeMask` and `edgeMask` for what is hidden, `paint(colours)` for new ones. The stage paints it when `colours` changes.                                               |
| `repaint(sigma, graph, done)`           | Reads the labels' colour again: those on screen now, the rest `REPAINT_SLICE` (2,000) a frame.                                                                                                                                                                                                         |
| `StageFlags`                            | A view's flags: their names, and a function giving an item's as bits.                                                                                                                                                                                                                                  |
| `whenFlag(flag, values)`                | A style rule: while an item has the flag, these values apply.                                                                                                                                                                                                                                          |
| `markItems(each, flags, known, set)`    | Gives sigma the flags of the items whose flags changed since `known`.                                                                                                                                                                                                                                  |
| `nearestInDirection(from, points, key)` | The node nearest a screen point in an arrow key's direction: distance along it plus twice the distance across.                                                                                                                                                                                         |
| `nextNode(points, start, key, middle)`  | Where an arrow takes the cursor: the nearest node that way, staying put at an edge, or the node nearest the middle with no cursor.                                                                                                                                                                     |
| `selectMode(event)`                     | Shift adds, Ctrl or Cmd toggles, anything else replaces.                                                                                                                                                                                                                                               |
| `prefersReducedMotion()`                | Whether the analyst asked for reduced motion; sigma's wheel, double-click zoom and drag glide move at once when they have.                                                                                                                                                                             |

## Using it

The view builds its scene and its styles with `useMemo`, calls the hook, puts `container` on the element sigma draws into, `spoken` on a polite live region inside `VisuallyHidden`, and `onKey` on the element's `onKeyDown` (a view with keys of its own handles those first and passes the rest on). It renders its tooltip from `tip` and gives `camera` to `CameraControls`.

## Keyboard

On the stage: the arrows move the cursor between nodes, Enter selects it (Shift adds, Ctrl or Cmd toggles), Escape clears the selection, `+` or `=` zooms in, `-` zooms out, `F` fits, `.` focuses the selection. Keys with Ctrl, Cmd or Alt go to the camera's rules, which leave them alone. The cursor is the shared hover, so the other views light the same node, and the live region speaks what the view's `describe` says about it.

## Motion

Under reduced motion sigma's zoom, double-click zoom and inertia take no time.

## Tokens used

None of its own: the stage draws nothing. The view's styles carry the skin's colours.
