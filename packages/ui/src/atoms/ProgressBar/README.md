# ProgressBar

**Layer:** atom · **Ticket:** BW-10-C01 · **Milestone:** M10

## Purpose

Determinate or indeterminate progress.

## Props

| Prop    | Type     | Default  | Notes                                                               |
| ------- | -------- | -------- | ------------------------------------------------------------------- |
| `value` | `number` | –        | 0 to 1, kept inside that. Left out, the bar only says it is working |
| `label` | `string` | required | What is progressing, for a screen reader                            |

## States

| State   | Looks like                                 | Story     |
| ------- | ------------------------------------------ | --------- |
| default | The done part of the track in the accent   | `Default` |
| loading | A third of the bar travels along the track | `Loading` |

## Keyboard

It takes no focus.

## Accessibility

A `progressbar` named by `label`. It gives a value only when there is one, rounded down, so it never says 100 before the end. With reduced motion the travelling part stands still in the middle.

## Tokens used

`--space-0`, `--space-1`, `--radius-pill`, `--surface-3`, `--accent`, `--motion-base`, `--ease`.

## Do / don't

- Do: leave `value` out when the total isn't known.
- Don't: guess an amount, or use it for a pane that is loading; that is LoadingState.
