# ReceiptViewer

**Layer:** viewer · **Ticket:** BW-09-C23 · **Milestone:** M9

## Purpose

One transaction or observation receipt: fields, accounts and links to entities.

## Props

| Prop           | Type                     | Default  | Notes                                                            |
| -------------- | ------------------------ | -------- | ---------------------------------------------------------------- |
| `receipt`      | `Receipt \| null`        | required | A chain read, as ADR-042 has it; null when there is none to show |
| `response`     | `string`                 | –        | The file with the response's bytes, shown as a chip              |
| `entities`     | `{ kind, id, label? }[]` | `[]`     | What in the case it is about                                     |
| `onOpenEntity` | `(entity) => void`       | required | Called with the one pressed                                      |
| `onOpenFile`   | `(path: string) => void` | required | Called with `response`                                           |
| `loading`      | `boolean`                | `false`  | Holds the place                                                  |
| `error`        | `string`                 | –        | The error itself. It shows over `loading` and the receipt        |
| `onRetry`      | `() => void`             | –        | Leave it out when trying again can't help                        |

`ReceiptTab` is the viewer in a tab, as the registry has it. It reads `receipts/<digest>.json`, and `entitiesOf` finds what the read asked for in the index, then the wallets, tokens and programs its transaction touches.

## States

| State   | Looks like                                                     | Story                |
| ------- | -------------------------------------------------------------- | -------------------- |
| default | The method, its fields, what it is about, and what was asked   | `Default`            |
| empty   | `No receipt`                                                   | `Empty`              |
| error   | `The receipt couldn't be read`, the error to copy, and a retry | `ErrorStory` (Error) |
| loading | Skeleton rows                                                  | `Loading`            |

## Keyboard

Tab moves through the scrolling body, each copy button, each entity and the response's file. Enter or Space copies or opens it.

## Accessibility

An article named `Receipt`, with a level 2 heading from PaneHeader and a level 3 heading over each part. The fields are a description list. An error is announced.

## Tokens used

`--space-0`, `--space-1`, `--space-2`, `--space-3`, `--pane-pad-x`, `--border`, `--border-width`, `--font-mono`, `--text`, `--text-sm`, `--leading-ui`.

## Do / don't

- Do: say that nothing here checks the digests. `burn verify` does.
- Don't: call a receipt verified because it could be read.
