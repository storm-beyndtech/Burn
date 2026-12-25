# ListRow

**Layer:** molecule · **Ticket:** BW-07-C08 · **Milestone:** M7

## Purpose

A generic row: icon, primary and secondary text, trailing meta.

Ported from the replay's `.ws-link`, with the 2px edge of its open case (`.ws-pane li button[data-active]`) when selected. See `docs/intake/replay-viz-components.md`.

## Props

| Prop        | Type        | Default  | Notes                                      |
| ----------- | ----------- | -------- | ------------------------------------------ |
| `icon`      | `IconName`  | –        | A small icon before the words              |
| `primary`   | `ReactNode` | required | One line, cut with an ellipsis             |
| `secondary` | `ReactNode` | –        | One muted line under it                    |
| `meta`      | `ReactNode` | –        | A count, time or amount in Mono, never cut |
| `selected`  | `boolean`   | `false`  | The row whose item is shown now            |
| `disabled`  | `boolean`   | `false`  | Focusable, does nothing                    |

## States

| State    | Looks like                                                                        | Story      |
| -------- | --------------------------------------------------------------------------------- | ---------- |
| default  | No fill                                                                           | `Default`  |
| hover    | `--hover-bg`                                                                      | `Hover`    |
| focus    | 1px `--focus-ring`                                                                | `Focus`    |
| active   | `--active-bg` while pressed; selected has `--selection-bg` and the `--ember` edge | `Active`   |
| disabled | `--opacity-disabled`                                                              | `Disabled` |

## Keyboard

| Key           | Does           |
| ------------- | -------------- |
| Tab           | Focuses it     |
| Enter / Space | Runs `onClick` |

## Accessibility

A native `button` named by its words and meta. The selected row has `aria-current`. Other button attributes pass through.

## Tokens used

`--space-3`, `--space-8`, `--space-1`, `--space-2`, `--radius-control`, `--text`, `--text-muted`, `--font-mono`, `--text-xs`, `--numeric`, `--hover-bg`, `--focus-width`, `--focus-ring`, `--focus-offset`, `--active-bg`, `--selection-bg`, `--space-half`, `--ember`, `--opacity-disabled`.

## Do / don't

- Do: keep `meta` to one short figure.
- Don't: put a control inside it: the whole row is one button.
