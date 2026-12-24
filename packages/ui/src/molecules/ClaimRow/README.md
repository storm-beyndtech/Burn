# ClaimRow

**Layer:** molecule · **Ticket:** BW-09-C12 · **Milestone:** M9

## Purpose

One claim: EvidenceTag, text, Confidence, ReceiptChips. Missing receipt shows as a gap.

## Props

| Prop            | Type                                            | Default  | Notes                                                     |
| --------------- | ----------------------------------------------- | -------- | --------------------------------------------------------- |
| `text`          | `string`                                        | required | The claim, in the case's own words                        |
| `tier`          | `'observed' \| 'derived' \| 'hypothesis'`       | required | How it is known                                           |
| `confidence`    | `number \| 'high' \| 'medium' \| 'low' \| null` | required | From 0 to 1, or the case's word; null when it doesn't say |
| `receipts`      | `{ id, type, missing? }[]`                      | required | In the order they are cited; none is a gap                |
| `onOpen`        | `() => void`                                    | required | Opens the claim where the case makes it                   |
| `onOpenReceipt` | `(receipt) => void`                             | required | Also called for a missing one                             |

## States

| State   | Looks like                                                                          | Story                |
| ------- | ----------------------------------------------------------------------------------- | -------------------- |
| default | The tier's letter, the claim, its confidence, and its receipts under it             | `Default`            |
| hover   | The hover fill behind the claim                                                     | `Hover`              |
| focus   | The focus ring on the claim                                                         | `Focus`              |
| active  | The active fill                                                                     | `Active`             |
| error   | A missing receipt dashed in its place; with none at all, a dashed line that says so | `ErrorStory` (Error) |

## Keyboard

| Key            | Does                                     |
| -------------- | ---------------------------------------- |
| Tab            | Moves to the claim, then to each receipt |
| Enter or Space | Opens what is focused                    |

## Accessibility

The claim is a button read as its tier, its words and its confidence. The receipts are a list beside it, not inside it.

## Tokens used

`--space-0`, `--space-half`, `--space-1`, `--space-2`, `--control-md`, `--icon-sm`, `--icon-md`, `--hover-bg`, `--active-bg`, `--focus-width`, `--focus-offset`, `--focus-ring`, `--border-width`, `--receipt-missing`, `--radius-control`, `--text`.

## Do / don't

- Do: keep the case's words. A claim is quoted, not summarised.
- Don't: put claims of different tiers in one list. ClaimsSection groups them.
