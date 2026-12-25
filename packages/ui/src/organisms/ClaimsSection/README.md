# ClaimsSection

**Layer:** organism · **Ticket:** BW-09-C17 · **Milestone:** M9

## Purpose

Inspector section listing claims about the selection, in three separate groups: Observed, Derived, Hypothesis. A tier with none, and a section with none, is not drawn.

## Props

| Prop      | Type                                         | Default  | Notes                                                  |
| --------- | -------------------------------------------- | -------- | ------------------------------------------------------ |
| `claims`  | `{ id, text, tier, confidence, receipts }[]` | required | In the case's order; each goes under its own tier      |
| `onOpen`  | `(claim: Claim) => void`                     | required | Opens a claim, where its receipts are                  |
| `title`   | `string`                                     | `Claims` | The section's heading                                  |
| `loading` | `boolean`                                    | `false`  | Holds the place; the header claims no count            |
| `error`   | `string`                                     | –        | The error itself. It shows over `loading` and the list |
| `onRetry` | `() => void`                                 | –        | Leave it out when trying again can't help              |

Only whether the section is collapsed, and how much of a long tier is listed, lives in it.

## States

| State   | Looks like                                                                                                                                                 | Story                |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| default | Observed, Derived, Hypothesis, each with its mark and count. Four claims of a tier, then a button for more. A tier of several with no receipt says so once | `Default`            |
| error   | `The claims couldn't be read`, the error to copy, and a retry                                                                                              | `ErrorStory` (Error) |
| loading | Three skeleton rows                                                                                                                                        | `Loading`            |

## Keyboard

Tab moves through the header, then each claim. Enter or Space on the header collapses or opens the section, and on a claim opens it.

## Accessibility

A heading that is a disclosure (SectionHeader) over three level 4 headings, each naming its own list. A tier is said in words as well as in colour. An error is announced.

## Tokens used

`--space-2`, `--text`, `--space-5`, `--space-half`, `--space-0`, `--space-3`, `--text-faint`, `--text-sm`, `--leading-ui`, `--font-mono`, `--text-xs`, `--weight-regular`, `--numeric`.

## Do / don't

- Do: pass every claim. A claim with no receipt says so, or its tier does.
- Don't: sort claims of different tiers into one list, by confidence or anything else.
