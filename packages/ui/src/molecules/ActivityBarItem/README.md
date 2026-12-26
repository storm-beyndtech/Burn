# ActivityBarItem

**Layer:** molecule · **Ticket:** BW-07-C13 · **Milestone:** M7

## Purpose

One view in the ActivityBar: its glyph, whether it is on screen, and a dot when it is put away. It is dragged onto the Workspace to stand where it is dropped.

## Props

| Prop      | Type                              | Default  | Notes                                                  |
| --------- | --------------------------------- | -------- | ------------------------------------------------------ |
| `viewId`  | `string`                          | required | What a drag carries, under `VIEW_DRAG`                 |
| `icon`    | `IconName`                        | required |                                                        |
| `label`   | `string`                          | required | The tooltip and the accessible name                    |
| `place`   | `'shown' \| 'behind' \| 'hidden'` | required | On screen, behind another tab, or put away             |
| `kbd`     | `string[]`                        | –        | The keys that do the same, in the tooltip              |
| `bar`     | `'side' \| 'bottom'`              | `'side'` | Along the bottom on a phone, where it can't be dragged |
| `onClick` | `() => void`                      | –        |                                                        |

## States

| State   | Looks like                                                            | Story       |
| ------- | --------------------------------------------------------------------- | ----------- |
| default | The glyph, muted: behind another tab                                  | `Default`   |
| hover   | The glyph in the foreground                                           | `Hover`     |
| focus   | The focus ring                                                        | `Focus`     |
| active  | The glyph in the foreground, with a mark on the outer edge of the bar | `Active`    |
| hidden  | The glyph, muted, with a dot                                          | `AllStates` |

## Keyboard

Tab reaches it. Enter or Space is a click. Dragging has commands beside it: Move and Split.

## Accessibility

A toggle button, pressed while its view is on screen. A view put away says `hidden` in its name, so the dot isn't the only sign.

## Tokens used

`--activitybar-width`, `--space-0`, `--space-3`, `--space-half`, `--text-muted`, `--text`, `--text-faint`, `--focus-width`, `--focus-ring`, `--focus-offset`, `--dot-size`, `--radius-pill`.

## Do / don't

- Do: give it the glyph the view's registry entry has.
- Don't: colour the mark. Colour means money, or the clock.
