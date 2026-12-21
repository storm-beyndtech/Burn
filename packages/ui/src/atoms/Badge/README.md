# Badge

**Layer:** atom · **Ticket:** BW-06-C01 · **Milestone:** M6

## Purpose

A small count or label.

Ported from the replay rail's count pill (rugburn-client `case-workstation.css`, `.ws-rail .ws-icon b`, at `33d4a49`); see `docs/intake/replay-viz-components.md`.

## Props

| Prop       | Type                                                          | Default     | Notes                                                              |
| ---------- | ------------------------------------------------------------- | ----------- | ------------------------------------------------------------------ |
| `tone`     | `'neutral' \| 'accent' \| 'danger' \| 'warning' \| 'success'` | `'neutral'` | `accent` is the replay's pill, ember; status tones use their fills |
| `children` | `ReactNode`                                                   | required    | A number or a word or two                                          |

## States

| State   | Looks like                                                    | Story     |
| ------- | ------------------------------------------------------------- | --------- |
| default | A 14px mono pill in its tone, tabular figures, never wrapping | `Default` |

`AllStates` shows every tone with a one-digit count, a wide count and a word.

## Keyboard

None. A badge is not interactive.

## Accessibility

Plain text in a `span`, read together with what it sits beside (a section title, a rail item). Colour never carries the meaning on its own: the count or word does. Status tones pair each colour with its own fill, as the contrast rules in 04-design-tokens check.

## Tokens used

`--icon-sm`, `--space-0`, `--space-1`, `--radius-pill`, `--font-mono`, `--text-xs`, `--numeric`, `--weight-semibold`, `--surface-3`, `--text-muted`, `--border-width`, `--border`, `--ember`, `--accent-fg`, `--danger-bg`, `--danger`, `--warning-bg`, `--warning`, `--success-bg`, `--success`.

## Do / don't

- Do: keep it to a count or a word or two.
- Don't: use it as a button or a status light; it has no states.
