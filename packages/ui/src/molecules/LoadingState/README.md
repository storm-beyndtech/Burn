# LoadingState

**Layer:** molecule · **Ticket:** BW-07-C11 · **Milestone:** M7

## Purpose

Skeleton rows. Shows a label only after 300ms, to avoid flashing.

The replay has none, since its case is built into the page. See `docs/intake/replay-viz-components.md`.

## Props

| Prop    | Type     | Default     | Notes                              |
| ------- | -------- | ----------- | ---------------------------------- |
| `rows`  | `number` | `4`         | How many rows to hold the place of |
| `label` | `string` | `'Loading'` | What is loading                    |

## States

| State   | Looks like                                                 | Story     |
| ------- | ---------------------------------------------------------- | --------- |
| loading | Nothing for `--loading-delay`, then the label and the rows | `Loading` |

## Keyboard

It takes no focus.

## Accessibility

`role="status"`: the label is read out when it appears, so what loads within 300ms is never announced. The rows are hidden.

## Tokens used

`--space-0`, `--space-3`, `--icon-md`, `--pane-pad-x`, `--pane-pad-y`.

## Do / don't

- Do: name what is loading when the pane doesn't.
- Don't: leave it up after a failure; that is ErrorState.
