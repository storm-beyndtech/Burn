# CopyableValue

**Layer:** molecule · **Ticket:** BW-09-C07 · **Milestone:** M9

## Purpose

A value plus a copy button with an inline "Copied" confirmation for `--feedback-duration` (1200ms).

## Props

| Prop      | Type        | Default            | Notes                                   |
| --------- | ----------- | ------------------ | --------------------------------------- |
| `value`   | `string`    | required           | What a press copies, whole              |
| `display` | `ReactNode` | the value, in Mono | What to show for it, such as an Address |

## States

| State   | Looks like                                                             | Story     |
| ------- | ---------------------------------------------------------------------- | --------- |
| default | The value, then a small copy button                                    | `Default` |
| hover   | The button's hover fill and its tooltip                                | `Hover`   |
| focus   | The focus ring on the button; the tooltip opens                        | `Focus`   |
| active  | Just pressed: a check, and "Copied"; "Couldn't copy" if it was blocked | `Active`  |

## Keyboard

| Key            | Does                |
| -------------- | ------------------- |
| Tab            | Moves to the button |
| Enter or Space | Copies              |

## Accessibility

The button is named "Copy". What came of it is a `status`, so it is read out without moving the focus.

## Tokens used

`--space-1`, `--font-ui`, `--text-xs`, `--text-muted`, `--danger`, `--leading-ui`, `--feedback-duration`.

## Do / don't

- Do: show a shortened value and copy the whole one.
- Don't: raise a toast for a copy. The words are beside the button.
