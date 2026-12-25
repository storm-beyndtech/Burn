# EntityChip

**Layer:** molecule · **Ticket:** BW-09-C11 · **Milestone:** M9

## Purpose

A clickable entity (wallet, token, tx, program) that opens it in a tab.

## Props

| Prop       | Type                                       | Default  | Notes                                           |
| ---------- | ------------------------------------------ | -------- | ----------------------------------------------- |
| `kind`     | `'wallet' \| 'token' \| 'program' \| 'tx'` | required | The icon, and the word read out                 |
| `id`       | `string`                                   | required | The whole address or signature                  |
| `label`    | `string`                                   | none     | The case's name for it, in place of the address |
| `evidence` | `'observed' \| 'derived' \| 'hypothesis'`  | none     | How the case knows about it, as a letter        |
| `disabled` | `boolean`                                  | `false`  | Stays focusable, does nothing                   |
| `onOpen`   | `() => void`                               | required | Opens it in a tab                               |

## States

| State    | Looks like                                                             | Story      |
| -------- | ---------------------------------------------------------------------- | ---------- |
| default  | A hairline box: the kind's icon, the name or the address, and the tier | `Default`  |
| hover    | The strong line on the hover fill; the whole address in a tooltip      | `Hover`    |
| focus    | The focus ring; the tooltip opens                                      | `Focus`    |
| active   | The active fill                                                        | `Active`   |
| disabled | Dimmed                                                                 | `Disabled` |

## Keyboard

| Key            | Does              |
| -------------- | ----------------- |
| Tab            | Moves to the chip |
| Enter or Space | Opens the entity  |

## Accessibility

A button named by its kind, its name or whole address, and its tier. Disabled is `aria-disabled`, so it can still be reached and read.

## Tokens used

`--space-0`, `--space-2`, `--icon-gap`, `--control-sm`, `--border-width`, `--border`, `--border-strong`, `--radius-control`, `--hover-bg`, `--active-bg`, `--opacity-disabled`, `--focus-width`, `--focus-offset`, `--focus-ring`, `--text`, `--text-muted`.

## Do / don't

- Do: pass the case's name when there is one. The address is one hover away.
- Don't: use it for a source. That is ReceiptChip.
