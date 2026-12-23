# Skeleton

**Layer:** atom · **Ticket:** BW-07-C04 · **Milestone:** M7

## Purpose

A placeholder block while loading.

The replay has none, since its case is built into the page. See `docs/intake/replay-viz-components.md`.

## Props

| Prop     | Type        | Default    | Notes                                    |
| -------- | ----------- | ---------- | ---------------------------------------- |
| `width`  | `string`    | `'100%'`   | A CSS width                              |
| `height` | `SizeToken` | `'iconSm'` | Each line's height, a size token by name |
| `lines`  | `number`    | `1`        | The last of several is shorter           |

## States

| State   | Looks like                                                     | Story     |
| ------- | -------------------------------------------------------------- | --------- |
| loading | Nothing for `--loading-delay`, then `--surface-3` bars fade in | `Loading` |

## Keyboard

It takes no focus.

## Accessibility

Hidden from screen readers: LoadingState says what is loading. It doesn't shimmer, so reduced motion only drops the fade.

## Tokens used

`--width`, `--height`, `--space-2`, `--space-8`, `--surface-3`, `--radius-control`, `--motion-base`, `--ease`, `--loading-delay`.

## Do / don't

- Do: match the size of what will replace it.
- Don't: use it alone for a pane; that is LoadingState.
