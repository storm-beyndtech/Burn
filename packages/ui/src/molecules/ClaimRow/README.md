# ClaimRow

**Layer:** molecule · **Ticket:** BW-09-C12 · **Milestone:** M9

## Purpose

One claim, pressable: its words, three lines of them at most, then one quiet line with its name, how sure it is and how many receipts it has.

## Props

| Prop         | Type                                            | Default  | Notes                                                     |
| ------------ | ----------------------------------------------- | -------- | --------------------------------------------------------- |
| `text`       | `string`                                        | required | The claim, in the case's own words                        |
| `name`       | `string`                                        | –        | What the case calls it, such as `OBS-014`                 |
| `tier`       | `'observed' \| 'derived' \| 'hypothesis'`       | required | How it is known                                           |
| `confidence` | `number \| 'high' \| 'medium' \| 'low' \| null` | required | From 0 to 1, or the case's word; null when it doesn't say |
| `receipts`   | `{ id, type, missing? }[]`                      | required | In the order they are cited; none is a gap                |
| `gapSaid`    | `boolean`                                       | `false`  | The list has said that none of its claims has a receipt   |
| `onOpen`     | `() => void`                                    | required | Opens the claim, where its receipts are                   |

## States

| State   | Looks like                                                         | Story                |
| ------- | ------------------------------------------------------------------ | -------------------- |
| default | The claim, then its name, confidence and count of receipts         | `Default`            |
| hover   | The hover fill                                                     | `Hover`              |
| focus   | The focus ring on the claim                                        | `Focus`              |
| active  | The active fill                                                    | `Active`             |
| error   | `1 missing` in red after the count. With none at all, `no receipt` | `ErrorStory` (Error) |

## Keyboard

| Key            | Does                  |
| -------------- | --------------------- |
| Tab            | Moves to the claim    |
| Enter or Space | Opens what is focused |

## Accessibility

One button, read as its tier, its words, its name, its confidence and its receipts.

## Tokens used

`--space-1`, `--space-2`, `--space-3`, `--radius-control`, `--text`, `--hover-bg`, `--focus-width`, `--focus-ring`, `--focus-offset`, `--active-bg`, `--space-0`, `--text-muted`, `--text-sm`, `--leading-ui`, `--receipt-missing`.

## Do / don't

- Do: keep the case's words. A claim is quoted, not summarised.
- Don't: put claims of different tiers in one list. ClaimsSection groups them.
