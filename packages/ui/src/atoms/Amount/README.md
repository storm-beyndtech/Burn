# Amount

**Layer:** atom · **Ticket:** BW-09-C02 · **Milestone:** M9

## Purpose

A number with its unit: fixed decimals per unit, tabular digits, sign tone. Takes a bigint in the base unit of its asset (lamports for SOL, wei for ETH on Base) and the decimals of that asset.

## Props

| Prop       | Type                                                                     | Default    | Notes                                                                                                               |
| ---------- | ------------------------------------------------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------- |
| `value`    | `bigint \| string \| number`                                             | required   | A whole number of the smallest unit: lamports, wei, cents                                                           |
| `unit`     | `'SOL' \| 'lamports' \| 'ETH' \| 'wei' \| 'USD' \| 'token' \| 'credits'` | required   | Its name, and where the point goes                                                                                  |
| `decimals` | `number`                                                                 | the unit's | SOL 9, ETH 18, USD 2, the rest 0. Pass a token's own                                                                |
| `signed`   | `boolean`                                                                | `false`    | A plus on money in; money out always has its minus                                                                  |
| `symbol`   | `string`                                                                 | `tokens`   | What a `token` is called                                                                                            |
| `brief`    | `boolean`                                                                | `false`    | Cut to a glance: two decimals, none from 1,000 up, and an ellipsis for the cut. Never rounded; the title has it all |
| `size`     | `'sm' \| 'lg'`                                                           | `'sm'`     | `lg` is the one large figure of a pane                                                                              |

## States

| State   | Looks like                                                                | Story     |
| ------- | ------------------------------------------------------------------------- | --------- |
| default | The number in Mono with every decimal, then its unit in the faint tone    | `Default` |
| empty   | "no amount"; "unreadable amount" for one that isn't an exact whole number | `Empty`   |

## Keyboard

None. Amount is not interactive.

## Accessibility

The sign is a character, so the direction never rests on the colour.

## Tokens used

`--text`, `--numeric`, `--leading-ui`, `--font-mono`, `--text-sm`, `--font-ui`, `--text-h1`, `--weight-semibold`, `--leading-h1`, `--text-faint`, `--weight-regular`, `--success`, `--danger`.

## Do / don't

- Do: pass the bigint the case holds. Every digit is shown, or is in the title, since an amount is evidence.
- Don't: pass SOL as `1.5`. It is lamports or it is unreadable, never a guess.
