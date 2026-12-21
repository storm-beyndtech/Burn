# Toolbar

**Layer:** molecule · **Ticket:** BW-06-C07 · **Milestone:** M6

## Purpose

A row of IconButtons in groups, with roving focus (arrow keys). Exports `Toolbar` and `ToolbarGroup`.

The look is the replay's floating map toolbar (rugburn-client `case-workstation.css`, `.ws-layers`, at `33d4a49`); see `docs/intake/replay-viz-components.md`.

## Props

`Toolbar`

| Prop       | Type        | Default  | Notes                                          |
| ---------- | ----------- | -------- | ---------------------------------------------- |
| `label`    | `string`    | required | The toolbar's accessible name                  |
| `children` | `ReactNode` | required | `ToolbarGroup`s; a Separator goes between each |

`ToolbarGroup`: `children` (IconButtons).

## States

| State   | Looks like                                     | Story     |
| ------- | ---------------------------------------------- | --------- |
| default | A raised, square strip with a hairline         | `Default` |
| focus   | The focus ring on one button, its tooltip open | `Focus`   |

## Keyboard

One Tab stop: the last focused button (the first at the start). Left and Right move between buttons across groups and wrap; Home and End go to the ends.

## Accessibility

`role="toolbar"` with `aria-label` and `aria-orientation="horizontal"`; each group is `role="group"`. Disabled IconButtons stay focusable (they use `aria-disabled`), as the toolbar pattern expects.

## Tokens used

`--surface-3`, `--border`, `--border-width`, `--space-half`.

## Do / don't

- Do: group buttons by what they act on (view, selection, layout).
- Don't: put text buttons or inputs in it; the arrow keys belong to the toolbar.
