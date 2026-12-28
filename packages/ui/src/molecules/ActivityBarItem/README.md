# ActivityBarItem

**Layer:** molecule · **Ticket:** BW-07-C13 · **Milestone:** M7

## Purpose

One view in the ActivityBar: its glyph, a mark while it is the one in use, and a dot when it is put away. It is dragged onto the Workspace to stand where it is dropped.

## Props

| Prop      | Type                              | Default  | Notes                                                  |
| --------- | --------------------------------- | -------- | ------------------------------------------------------ |
| `viewId`  | `string`                          | required | What a drag carries, under `VIEW_DRAG`                 |
| `icon`    | `IconName`                        | required |                                                        |
| `label`   | `string`                          | required | The tooltip and the accessible name                    |
| `place`   | `'shown' \| 'behind' \| 'hidden'` | required | On screen, behind another tab, or put away             |
| `active`  | `boolean`                         | `false`  | The view in use. At most one item of a bar is          |
| `kbd`     | `string[]`                        | –        | The keys that do the same, in the tooltip              |
| `bar`     | `'side' \| 'bottom'`              | `'side'` | Along the bottom on a phone, where it can't be dragged |
| `onClick` | `() => void`                      | –        |                                                        |

## States

| State   | Looks like                                                                                                                                 | Story       |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| default | The glyph, dimmed: on screen or not                                                                                                        | `Default`   |
| hover   | The glyph in the foreground                                                                                                                | `Hover`     |
| focus   | The focus ring                                                                                                                             | `Focus`     |
| active  | Raised to the panes' surface and joined to them, the glyph in the foreground, the ember on its solid part and in stripes on the outer edge | `Active`    |
| hidden  | The glyph, muted, with a dot                                                                                                               | `AllStates` |

## Motion

Coming into use moves the glyph once, for `--motion-icon`: the page rises, the picked way runs out to its wallet, the hub swells, the scales come level, the rocket leaves, the bot blinks, the clock goes round. Then it is still. With reduced motion nothing moves. Which part moves is a `data-part` in the glyph (`@burn/icons`, `sets/burn.ts`).

## Keyboard

Tab reaches it. Enter or Space is a click. Dragging has commands beside it: Move and Split.

## Accessibility

A toggle button, pressed while its view is on screen. The one in use has `aria-current`. A view put away says `hidden` in its name, so the dot isn't the only sign.

## Tokens used

`--activitybar-width`, `--space-0`, `--space-2`, `--space-half`, `--text-muted`, `--text`, `--ember`, `--surface-1`, `--opacity-rest`, `--border-width`, `--space-1`, `--icon-mark`, `--motion-icon`, `--ease`, `--text-faint`, `--focus-width`, `--focus-ring`, `--focus-offset`, `--dot-size`, `--radius-pill`.

## Do / don't

- Do: give it the glyph the view's registry entry has.
- Don't: loop a movement, or add one on hover. The bar is always in view.
- Don't: mark more than one. What else is on screen, the screen shows.
