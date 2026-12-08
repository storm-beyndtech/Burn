# Mono

**Layer:** atom · **Ticket:** BW-02-C03 · **Milestone:** M2

## Purpose

Monospace text with tabular digits, for code-like values.

## Props

| Prop       | Type                                                                   | Default     | Notes                                 |
| ---------- | ---------------------------------------------------------------------- | ----------- | ------------------------------------- |
| `size`     | `'xs' \| 'sm' \| 'md'`                                                 | required    | `--text-xs`, `--text-sm`, `--text-md` |
| `tone`     | `'default' \| 'muted' \| 'faint' \| 'accent' \| 'danger' \| 'success'` | `'default'` | The same tones as Text                |
| `children` | `ReactNode`                                                            | –           | The value                             |

Other HTML attributes pass through to the `span`.

## States

| State    | Looks like                                    | Story      |
| -------- | --------------------------------------------- | ---------- |
| default  | `--font-mono` with tabular digits in `--text` | `Default`  |
| disabled | `--text-faint`, the token for disabled text   | `Disabled` |

`AllStates` shows every size and tone, and a right-aligned column of amounts.

## Keyboard

None. Mono is not interactive.

## Accessibility

Rendered as a `span` with the value as text, so screen readers read the full value. Danger is never the only signal for a negative amount: show the minus sign too (08-guardrails).

## Tokens used

`--font-mono`, `--numeric`, `--leading-ui`, `--text-xs`, `--text-sm`, `--text-md`, `--text`, `--text-muted`, `--text-faint`, `--accent`, `--danger`, `--success`

## Do / don't

- Do: use Mono for addresses, signatures, transaction IDs, source IDs, amounts and timestamps (08-guardrails).
- Do: right-align amounts in tables; tabular digits keep the columns straight.
- Don't: use Mono for prose or labels; use Text.
- Don't: truncate inside Mono; addresses use the middle ellipsis with the full value in the tooltip.
