# Callout

**Layer:** molecule · **Ticket:** BW-08-C02 · **Milestone:** M8

## Purpose

An inline note box (info, warning, danger, missing-receipt) for Markdown and the inspector.

## Props

| Prop       | Type                                           | Default  | Notes                           |
| ---------- | ---------------------------------------------- | -------- | ------------------------------- |
| `tone`     | `'info' \| 'warning' \| 'danger' \| 'missing'` | required | The icon, its name and the fill |
| `title`    | `string`                                       | –        | One line over the words         |
| `children` | `ReactNode`                                    | required | Words, or blocks from Markdown  |

## States

| State   | Looks like                                                                                    | Story     |
| ------- | --------------------------------------------------------------------------------------------- | --------- |
| default | `info` is neutral; `warning` and `danger` take their fills; `missing` is dashed, with no fill | `Default` |

`AllStates` shows every tone.

## Keyboard

None. Callout is not interactive.

## Accessibility

`role="note"`. The icon is named Note, Warning, Danger or Missing receipt, so the tone never rests on colour alone. It isn't announced when it appears: a failure that needs announcing is an ErrorState.

## Tokens used

`--space-0`, `--space-1`, `--space-2`, `--space-3`, `--border-width`, `--border`, `--radius-control`, `--surface-2`, `--warning-bg`, `--danger-bg`, `--receipt-missing`.

## Do / don't

- Do: use `missing` only for a receipt that isn't there; dashes in the danger tone mean that everywhere.
- Don't: make `info` blue. It is neutral, so colour stays with what needs acting on.
