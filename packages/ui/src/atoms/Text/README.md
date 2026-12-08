# Text

**Layer:** atom · **Ticket:** BW-02-C02 · **Milestone:** M2

## Purpose

Text on the type scale, with no free font sizes.

## Props

| Prop       | Type                                                                   | Default     | Notes                                                                         |
| ---------- | ---------------------------------------------------------------------- | ----------- | ----------------------------------------------------------------------------- |
| `size`     | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'h2' \| 'h1'`                         | required    | `--text-xs` … `--text-h1`; h1 uses `--leading-h1`, the rest `--leading-ui`    |
| `weight`   | `'regular' \| 'semibold'`                                              | `'regular'` | The only two weights                                                          |
| `tone`     | `'default' \| 'muted' \| 'faint' \| 'accent' \| 'danger' \| 'success'` | `'default'` | `--text`, `--text-muted`, `--text-faint`, `--accent`, `--danger`, `--success` |
| `truncate` | `boolean`                                                              | `false`     | One line, end ellipsis (08-guardrails: labels use an end ellipsis)            |
| `as`       | `ElementType`                                                          | `"span"`    | Use `h1`–`h3`, `p` or `label` when the text is one                            |

Other HTML attributes pass through to the element.

## States

| State    | Looks like                                  | Story      |
| -------- | ------------------------------------------- | ---------- |
| default  | `--text` at the chosen size                 | `Default`  |
| disabled | `--text-faint`, the token for disabled text | `Disabled` |

`AllStates` shows every size, both weights, every tone and truncation.

## Keyboard

None. Text is not interactive.

## Accessibility

Pick `as` for meaning (a heading is `as="h2"`, not a big span). Danger and success are never the only signal: pair them with words or an icon (08-guardrails). Numbers use `--numeric` (tabular digits).

## Tokens used

`--font-ui`, `--leading-ui`, `--leading-h1`, `--numeric`, `--text-xs`, `--text-sm`, `--text-md`, `--text-lg`, `--text-h2`, `--text-h1`, `--weight-regular`, `--weight-semibold`, `--text`, `--text-muted`, `--text-faint`, `--accent`, `--danger`, `--success`

## Do / don't

- Do: use `sm` for tree rows, tabs, tables and menus, `md` for body text and `lg` for pane titles.
- Don't: set a font size, weight or colour anywhere else.
- Don't: use `accent` for decoration; it marks links and focus.
- Don't: show addresses or IDs with Text; use Mono (middle ellipsis, tabular digits).
