# Surface

**Layer:** atom · **Ticket:** BW-02-C01 · **Milestone:** M2

## Purpose

A box at one of four elevation levels (`--surface-0` to `--surface-3`; level 3 also gets `--shadow-popover`). It's the only way to set a background and border.

## Props

| Prop       | Type               | Default  | Notes                                                                                                         |
| ---------- | ------------------ | -------- | ------------------------------------------------------------------------------------------------------------- |
| `level`    | `0 \| 1 \| 2 \| 3` | required | 0 app background, 1 edge groups and status bar, 2 centre content, 3 raised (popovers, menus, floating groups) |
| `bordered` | `boolean`          | `false`  | A `--border-width` line in `--border`                                                                         |
| `as`       | `ElementType`      | `"div"`  | Render a landmark (`section`, `aside`, `header`) when the box is one                                          |
| `children` | `ReactNode`        | –        |                                                                                                               |

Other HTML attributes (`aria-*`, `id`, `style`, `className`) pass through to the element.

## States

| State   | Looks like                                                  | Story     |
| ------- | ----------------------------------------------------------- | --------- |
| default | The level's surface colour; level 3 adds the popover shadow | `Default` |

`AllStates` shows every level with and without `bordered`.

## Keyboard

None. Surface is not interactive.

## Accessibility

No role of its own. Pass `as` to render a landmark, and name it with `aria-label` or `aria-labelledby`. Text on any level uses `--text`, which meets 4.5:1 on all four surfaces.

## Tokens used

`--surface-0`, `--surface-1`, `--surface-2`, `--surface-3`, `--shadow-popover`, `--border-width`, `--border`, `--text`

## Do / don't

- Do: use the level that matches where the box sits (04-design-tokens surface roles).
- Do: use level 3 only for raised things: popovers, menus, the palette, tooltips and floating groups.
- Don't: set a background or border on anything else; wrap it in a Surface instead.
- Don't: put a shadow on docked panes (levels 0 to 2 never get one).
