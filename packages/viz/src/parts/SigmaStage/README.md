# SigmaStage

**Layer:** viz · **Ticket:** BW-06-21 · **Milestone:** M6

## Purpose

The sigma plumbing GraphView and OperationMap share, in one hook, so each view keeps only what it draws: its scene, its look and its own overlays.

- sigma starts once the scene has nodes, so its first fit holds every node, and once the label font has loaded, since sigma rasterises labels the first time it draws them. It starts once per view, and the view's unmount kills it.
- The graphology graph follows the scene in place: what left is dropped, what stayed gets its new attributes, what came is added. sigma never starts over, so nothing jumps (09-visualization, Spatial continuity).
- A new look is handed to sigma in place (`setStyles`). The view memoises its styles, so sigma restyles only when the look changes.
- The pointer reads and writes the shared selection (BW-06-05): a click selects (Shift adds, Ctrl or Cmd toggles), the empty canvas clears, hover lights the node in every view and places the tooltip.
- The keyboard cursor, as the replay's map has it: the arrows move between nodes on screen, Enter selects the cursor, Escape clears the selection, and the camera's keys (BW-06-09) zoom, fit and focus.
- The camera actions do nothing until sigma has started.

## Parts

| Export                                  | What it is                                                                                                                                                          |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useSigmaStage(options)`                | The hook. Options: `scene` (nodes with `id`, `x`, `y`; edges with `id`, `from`, `to`; null draws nothing), `styles`, `primitives`, `skin`, `store`, `describe(id)`. |
| `SigmaStage`                            | What it returns: `graph`, `container` and `spoken` refs, `renderer`, `ready`, `tip`, `camera`, and `onKey(event)`, which returns whether it handled the key.        |
| `syncGraph(graph, scene)`               | Brings a graph in step with a scene in place, by node and edge id.                                                                                                  |
| `nearestInDirection(from, points, key)` | The node nearest a screen point in an arrow key's direction: distance along it plus twice the distance across.                                                      |
| `nextNode(points, start, key, middle)`  | Where an arrow takes the cursor: the nearest node that way, staying put at an edge, or the node nearest the middle with no cursor.                                  |
| `selectMode(event)`                     | Shift adds, Ctrl or Cmd toggles, anything else replaces.                                                                                                            |
| `prefersReducedMotion()`                | Whether the analyst asked for reduced motion; sigma's wheel, double-click zoom and drag glide move at once when they have.                                          |

## Using it

The view builds its scene and its styles with `useMemo`, calls the hook, puts `container` on the element sigma draws into, `spoken` on a polite live region inside `VisuallyHidden`, and `onKey` on the element's `onKeyDown` (a view with keys of its own, such as OperationMap's layer keys, handles those first and passes the rest on). It renders its tooltip from `tip` and gives `camera` to `CameraControls`.

## Keyboard

On the stage: the arrows move the cursor between nodes, Enter selects it (Shift adds, Ctrl or Cmd toggles), Escape clears the selection, `+` or `=` zooms in, `-` zooms out, `F` fits, `.` focuses the selection. Keys with Ctrl, Cmd or Alt go to the camera's rules, which leave them alone. The cursor is the shared hover, so the other views light the same node, and the live region speaks what the view's `describe` says about it.

## Motion

Under reduced motion sigma's zoom, double-click zoom and inertia take no time.

## Tokens used

None of its own: the stage draws nothing. The view's styles carry the skin's colours.
