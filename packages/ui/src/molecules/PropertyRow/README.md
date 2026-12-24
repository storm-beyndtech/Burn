# PropertyRow

**Layer:** molecule · **Ticket:** BW-09-C10 · **Milestone:** M9

## Purpose

A `label : value` pair in the inspector. The value slot takes any atom.

## Props

| Prop        | Type        | Default  | Notes                                             |
| ----------- | ----------- | -------- | ------------------------------------------------- |
| `label`     | `string`    | required | What the value is                                 |
| `children`  | `ReactNode` | none     | Any atom, or text; nothing at all shows as "none" |
| `copyValue` | `string`    | none     | Adds a copy button, which copies this             |

## States

| State   | Looks like                                    | Story     |
| ------- | --------------------------------------------- | --------- |
| default | The muted label, then the value               | `Default` |
| hover   | The hover fill, so the eye keeps to one row   | `Hover`   |
| empty   | "none", in the faint tone, and no copy button | `Empty`   |

## Keyboard

None of its own. The copy button is a CopyableValue's.

## Accessibility

A `dt` and a `dd`: put the rows in a `dl`.

## Tokens used

`--space-0`, `--space-half`, `--space-1`, `--space-2`, `--control-md`, `--hover-bg`.

## Do / don't

- Do: keep a row whose value is missing. "none" is something the investigator needs to see.
- Don't: use it outside a `dl`.
