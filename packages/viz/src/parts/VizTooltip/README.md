# VizTooltip

**Layer:** viz · **Ticket:** BW-06-C13 · **Milestone:** M6

## Purpose

The hover readout for every chart: label and value rows, the same layout in every view.

## Props

| Prop   | Type                                    | Default  | Notes                                                              |
| ------ | --------------------------------------- | -------- | ------------------------------------------------------------------ |
| `rows` | `{ label: string, value: ReactNode }[]` | required | Labels muted; values in Mono, tabular, right-aligned               |
| `x`    | `number`                                | required | The pointer, px from the chart's left; rounded                     |
| `y`    | `number`                                | required | The pointer, px from the chart's top; the readout sits below right |

The chart is the positioned parent: the readout is `position: absolute` inside it.

## States

| State   | Looks like                                 | Story     |
| ------- | ------------------------------------------ | --------- |
| default | A raised surface with label and value rows | `Default` |

## Keyboard

None: it follows the pointer, and keyboard focus in a chart shows the same rows (each view's job).

## Accessibility

A `status` region holding a description list, so a change is announced politely. It ignores the pointer, so it never blocks the chart under it.

## Tokens used

`--surface-3`, `--shadow-popover`, `--radius-popover`, `--z-tooltip`, `--text`, `--text-muted`, `--text-sm`, `--leading-ui`, `--font-mono`, `--numeric`, `--sidebar-min`, `--space-0`, `--space-1`, `--space-2`, `--space-3`, `--space-half`.

## Do / don't

- Do: format values before passing them (amounts with units, times with a zone).
- Don't: put buttons in it; it can't be reached.
