# ReceiptsSection

**Layer:** organism · **Ticket:** BW-08-C04 · **Milestone:** M8

## Purpose

Inspector section: receipts behind the selection, with missing receipts shown as gaps. None, nothing drawn.

## Props

| Prop       | Type                         | Default    | Notes                                                  |
| ---------- | ---------------------------- | ---------- | ------------------------------------------------------ |
| `receipts` | `{ id, type, missing? }[]`   | required   | In the order they are cited; `type` is ReceiptChip's   |
| `onOpen`   | `(receipt: Receipt) => void` | required   | Called with the one pressed, missing or not            |
| `loading`  | `boolean`                    | `false`    | Holds the place; the header claims no count            |
| `error`    | `string`                     | –          | The error itself. It shows over `loading` and the list |
| `onRetry`  | `() => void`                 | –          | Leave it out when trying again can't help              |
| `title`    | `string`                     | `Receipts` | The section's heading                                  |

Only whether the section is collapsed, and how many are listed, lives in it.

## States

| State   | Looks like                                                                                   | Story                |
| ------- | -------------------------------------------------------------------------------------------- | -------------------- |
| default | The chips in order, eight and then a button for more; a red line counts any that are missing | `Default`            |
| error   | `The receipts couldn't be read`, the error to copy, and a retry                              | `ErrorStory` (Error) |
| loading | Three skeleton rows                                                                          | `Loading`            |

## Keyboard

Tab moves through the header and each chip. Enter or Space on the header collapses or opens the section, and on a chip opens its receipt.

## Accessibility

A heading that is a disclosure (SectionHeader) over a list. It is not a landmark, since several inspectors can be open at once. A missing chip's name starts with "Missing"; an error is announced.

## Tokens used

`--space-2`, `--text`, `--space-0`, `--space-3`.

## Do / don't

- Do: pass missing receipts too. A list without them looks proved.
- Don't: pass an empty list when reading failed. No receipts and couldn't read them are different answers.
