# Confidence

**Layer:** atom · **Ticket:** BW-09-C05 · **Milestone:** M9

## Purpose

Confidence 0–1 shown as a two-digit number plus a 4-step bar. Never colour alone.

## Props

| Prop    | Type                                            | Default  | Notes                                                                        |
| ------- | ----------------------------------------------- | -------- | ---------------------------------------------------------------------------- |
| `value` | `number \| 'high' \| 'medium' \| 'low' \| null` | required | From 0 to 1, or the case's word; null or a number outside it is "not stated" |
| `size`  | `'sm' \| 'md'`                                  | `'sm'`   | `sm` in rows, `md` on its own                                                |

## States

| State   | Looks like                                             | Story       |
| ------- | ------------------------------------------------------ | ----------- |
| default | Two digits, then four steps filled a quarter at a time | `Default`   |
| a word  | `high confidence`, in words, with no bar               | `AllStates` |
| empty   | "not stated", in the faint tone, with no bar           | `Empty`     |

## Keyboard

None. Confidence is not interactive.

## Accessibility

Read as "Confidence 0.82", or "high confidence". The bar repeats the number, so it is hidden from a screen reader.

## Tokens used

`--font-mono`, `--font-ui`, `--numeric`, `--leading-ui`, `--text-xs`, `--text-sm`, `--text-muted`, `--text-faint`, `--border-strong`, `--border-width`, `--icon-gap`, `--space-1`, `--space-2`.

## Do / don't

- Do: show "not stated" when the case doesn't say. Zero is a statement.
- Do: keep a word as a word. Nobody said what number it stands for.
- Don't: round up. 0.999 shows as 0.99.
