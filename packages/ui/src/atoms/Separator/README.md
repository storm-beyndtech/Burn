# Separator

**Layer:** atom · **Ticket:** BW-02-C04 · **Milestone:** M2

## Purpose

A `--border-width` rule in `--border` between groups of items.

## Props

| Prop          | Type                         | Default  | Notes                                                                   |
| ------------- | ---------------------------- | -------- | ----------------------------------------------------------------------- |
| `orientation` | `'horizontal' \| 'vertical'` | required | Vertical stretches to the height of its flex row                        |
| `inset`       | `0 \| 1 \| 2`                | `0`      | Space at both ends of the rule: `--space-0`, `--space-1` or `--space-2` |

Rendered as an `hr`. Other HTML attributes pass through to it.

## States

| State   | Looks like               | Story     |
| ------- | ------------------------ | --------- |
| default | A 1px line in `--border` | `Default` |

`AllStates` shows both orientations at every inset.

## Keyboard

None. A separator is not focusable.

## Accessibility

A native `hr` (implicit `separator` role) with `aria-orientation`. It carries no text and no name.

## Tokens used

`--border-width`, `--border`, `--space-0`, `--space-1`, `--space-2`

## Do / don't

- Do: separate groups in menus, toolbars and the status bar.
- Don't: use it to outline a box; that's Surface's `bordered`.
- Don't: stack two separators or add one at the edge of a group.
