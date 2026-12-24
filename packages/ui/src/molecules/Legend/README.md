# Legend

**Layer:** molecule · **Ticket:** BW-06-C08 · **Milestone:** M6

## Purpose

A key for the colours and shapes a viz view draws: node kinds, evidence tiers, colour groups.

## Props

| Prop    | Type                                                                                | Default  | Notes                         |
| ------- | ----------------------------------------------------------------------------------- | -------- | ----------------------------- |
| `items` | `{ label, token: ColorToken, shape: 'square' \| 'circle' \| 'line' \| 'dashes' }[]` | required | Drawn in order; a Swatch each |

## States

| State   | Looks like                                        | Story     |
| ------- | ------------------------------------------------- | --------- |
| default | Swatches with muted labels, wrapping in a row     | `Default` |
| hover   | The row under the pointer comes to the foreground | `Hover`   |

## Keyboard

None: the key isn't interactive.

## Accessibility

A list named `Legend`, one item per entry. The swatch is decorative; the label carries the meaning, so colour is never the only cue.

## Tokens used

`--text-muted`, `--text`, `--text-sm`, `--leading-ui`, `--icon-gap`, `--space-1`, `--space-3`; each item's own colour token.

## Do / don't

- Do: use the same token the view draws with, so the key can't drift from the picture.
- Don't: use a legend for a single series; label the series instead.
