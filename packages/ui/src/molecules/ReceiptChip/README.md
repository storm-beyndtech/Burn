# ReceiptChip

**Layer:** molecule · **Ticket:** BW-08-C03 · **Milestone:** M8

## Purpose

A source reference (OBS-014, a tx signature, a URL). The missing state is dashed and shown in the danger tone.

## Props

| Prop         | Type                               | Default  | Notes                                                       |
| ------------ | ---------------------------------- | -------- | ----------------------------------------------------------- |
| `sourceId`   | `string`                           | required | The whole ID, signature, address or path                    |
| `sourceType` | `'obs' \| 'tx' \| 'url' \| 'file'` | required | The icon, the word read out, and how much of each end shows |
| `missing`    | `boolean`                          | `false`  | Cited, and not there                                        |
| `onOpen`     | `() => void`                       | required | Also called for a missing one                               |

## States

| State   | Looks like                                                       | Story                |
| ------- | ---------------------------------------------------------------- | -------------------- |
| default | A hairline box: the type's icon and the ID in Mono               | `Default`            |
| hover   | The strong line on the hover fill; the whole ID in a tooltip     | `Hover`              |
| focus   | The focus ring; the tooltip opens                                | `Focus`              |
| active  | The active fill                                                  | `Active`             |
| error   | `missing`: a dashed `--receipt-missing` line, in the danger tone | `ErrorStory` (Error) |

## Keyboard

| Key            | Does              |
| -------------- | ----------------- |
| Tab            | Moves to the chip |
| Enter or Space | Opens the receipt |

## Accessibility

A button named by its type and its whole ID, such as "transaction 5Kq9…" read in full. A missing one starts with "Missing", so it never rests on the dashes or the colour.

## Tokens used

`--space-0`, `--space-2`, `--icon-gap`, `--control-sm`, `--border-width`, `--border`, `--border-strong`, `--radius-control`, `--hover-bg`, `--active-bg`, `--focus-width`, `--focus-offset`, `--focus-ring`, `--text`, `--text-muted`, `--receipt-missing`.

## Do / don't

- Do: show a missing receipt in its place in the list, where the gap is.
- Don't: open a `url` from the chip itself. The caller decides, since an address in a case is not to be trusted.
