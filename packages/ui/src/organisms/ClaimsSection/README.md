# ClaimsSection

**Layer:** organism · **Ticket:** BW-09-C17 · **Milestone:** M9

## Purpose

Inspector section listing claims about the selection, in three separate groups: Observed, Derived, Hypothesis.

## Props

| Prop            | Type                                         | Default  | Notes                                                  |
| --------------- | -------------------------------------------- | -------- | ------------------------------------------------------ |
| `claims`        | `{ id, text, tier, confidence, receipts }[]` | required | In the case's order; each goes under its own tier      |
| `onOpen`        | `(claim: Claim) => void`                     | required | Opens a claim where the case makes it                  |
| `onOpenReceipt` | `(receipt, claim) => void`                   | required | Called with the receipt pressed, missing or not        |
| `loading`       | `boolean`                                    | `false`  | Holds the place; the header claims no count            |
| `error`         | `string`                                     | –        | The error itself. It shows over `loading` and the list |
| `onRetry`       | `() => void`                                 | –        | Leave it out when trying again can't help              |

Only whether the section is collapsed lives in it.

## States

| State   | Looks like                                                                         | Story                |
| ------- | ---------------------------------------------------------------------------------- | -------------------- |
| default | Observed, Derived, Hypothesis, each with its count; one with no claims says `None` | `Default`            |
| empty   | `No claims`                                                                        | `Empty`              |
| error   | `The claims couldn't be read`, the error to copy, and a retry                      | `ErrorStory` (Error) |
| loading | Three skeleton rows                                                                | `Loading`            |

## Keyboard

Tab moves through the header, then each claim and its receipts. Enter or Space on the header collapses or opens the section, and on a claim or a receipt opens it.

## Accessibility

A heading that is a disclosure (SectionHeader) over three level 4 headings, each naming its own list. A tier is said in words as well as in colour. An error is announced.

## Tokens used

`--space-0`, `--space-1`, `--space-2`, `--space-3`, `--text`.

## Do / don't

- Do: pass every claim. A claim with no receipt shows as a gap.
- Don't: sort claims of different tiers into one list, by confidence or anything else.
