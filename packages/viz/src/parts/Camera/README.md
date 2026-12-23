# Camera

**Layer:** viz · **Ticket:** BW-06-09 · **Milestone:** M6

## Purpose

Zoom, fit and focus-selection for GraphView and OperationMap, in a corner Toolbar. Fit is the replay's Fit button (rugburn-client `case-workstation.tsx`, `.ws-layers`, at `33d4a49`): the Scan glyph, on F.

The controls move only the camera. Node positions stay where the layout put them (09-visualization, Spatial continuity), and nothing recentres on a selection unless the analyst asks with Focus.

## Parts

| Export                                 | What it is                                                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `CameraControls`                       | The Toolbar: Zoom in, Zoom out, Fit to view, Focus the selection. Props `actions`, `selection`, `className`. |
| `cameraActions(renderer)`              | The actions for a sigma renderer: `zoomIn`, `zoomOut`, `fit`, `focus(ids)`.                                  |
| `cameraKey(event, actions, selection)` | The view's keys: `+` or `=`, `-`, `F`, `.`. Returns whether it handled the key.                              |
| `frame(points, minRatio?)`             | The camera that frames points in sigma's framed-graph space.                                                 |

OperationMap draws on its own canvas (ADR-044), so it gives `CameraControls` and `cameraKey` its own `CameraActions`; `cameraActions` and `frame` are sigma's.

## Keyboard

One Tab stop; Left and Right move between the buttons, Home and End go to the ends. On the view: `+` zooms in, `-` zooms out, `F` fits, `.` focuses the selection. Keys with Ctrl, Cmd or Alt are left alone.

## Motion

On sigma, camera moves take `--motion-panel` (140ms); the map's glide settles in about the same. Both happen at once under reduced motion.

## Tokens used

`--space-2`, `--z-sticky`, and the Toolbar's own.
