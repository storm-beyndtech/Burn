# FilterGroup

**Layer:** molecule · **Ticket:** BW-06-C09 · **Milestone:** M6

## Purpose

A titled list of checkable values with counts and swatches: node kinds, edge kinds, tiers.

The title and rows follow the replay's drawer lists (rugburn-client `case-workstation.css`, `.ws-drawer__section h3` and `.ws-link`, at `33d4a49`); see `docs/intake/replay-viz-components.md`.

## Props

| Prop       | Type                                | Default  | Notes                                               |
| ---------- | ----------------------------------- | -------- | --------------------------------------------------- |
| `title`    | `string`                            | required | Names the group                                     |
| `options`  | `{ value, label, count, token? }[]` | required | A row each, in order; count 0 disables the row      |
| `selected` | `string[]`                          | required | The values that are on                              |
| `onChange` | `(selected: string[]) => void`      | required | The values on after a change, in the options' order |

## States

| State    | Looks like                                                   | Story      |
| -------- | ------------------------------------------------------------ | ---------- |
| default  | Muted rows; checked rows in the foreground with an ember box | `Default`  |
| hover    | The hover fill on the row                                    | `Hover`    |
| focus    | The focus ring around the box                                | `Focus`    |
| disabled | A count-0 row: faint, can't be checked                       | `Disabled` |
| empty    | `Nothing to filter yet`                                      | `Empty`    |

## Keyboard

Tab moves through the boxes; Space checks or clears one. Disabled rows are skipped.

## Accessibility

A `fieldset` whose `legend` is the title; each row is a native checkbox inside its label, so the name is the label and count. The drawn box and swatch are decorative. Colour is never the only cue: each swatch has its label.

## Tokens used

`--text`, `--text-muted`, `--text-faint`, `--hover-bg`, `--ember`, `--accent-fg`, `--border-strong`, `--border-width`, `--radius-control`, `--row-height`, `--icon-sm`, `--icon-gap`, `--space-0`, `--space-1`, `--space-half`, `--font-mono`, `--text-xs`, `--text-sm`, `--weight-semibold`, `--leading-ui`, `--focus-width`, `--focus-ring`, `--focus-offset`, `--opacity-disabled`.

## Do / don't

- Do: give counts for the current case, so an empty value shows as disabled.
- Don't: hide values with a count of 0; the analyst should see they exist.
