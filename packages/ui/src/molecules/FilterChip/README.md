# FilterChip

**Layer:** molecule · **Ticket:** BW-06-C11 · **Milestone:** M6

## Purpose

A removable filter: a time window, an entity or a tag.

The look is the replay's layer toggle when on (rugburn-client `case-workstation.css`, `.ws-layers button[aria-pressed="true"]`, at `33d4a49`); see `docs/intake/replay-viz-components.md`.

## Props

| Prop       | Type         | Default  | Notes                                             |
| ---------- | ------------ | -------- | ------------------------------------------------- |
| `label`    | `string`     | required | Truncates with an ellipsis past the sidebar width |
| `onRemove` | `() => void` | required | The remove button, named `Remove <label>`         |
| `icon`     | `IconName`   | –        | The filter's kind, before the label               |

## States

| State   | Looks like                                   | Story     |
| ------- | -------------------------------------------- | --------- |
| default | The foreground on the hover fill, a hairline | `Default` |
| hover   | The strong line                              | `Hover`   |
| focus   | The focus ring on remove, its tooltip open   | `Focus`   |
| active  | Remove held down: the active fill            | `Active`  |

## Keyboard

Tab reaches the remove button; Enter or Space removes the filter.

## Accessibility

The remove button is an IconButton named `Remove <label>`, so a screen reader hears which filter goes. The kind icon is decorative.

## Tokens used

`--hover-bg`, `--active-bg`, `--text`, `--text-muted`, `--border`, `--border-strong`, `--border-width`, `--radius-control`, `--control-md`, `--sidebar-min`, `--space-2`, `--space-half`, `--icon-gap`, `--text-sm`, `--leading-ui`.

## Do / don't

- Do: show one chip per active filter, above the view it filters.
- Don't: use a chip as a toggle; a chip is always on until removed.
