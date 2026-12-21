# ColorGroupRow

**Layer:** molecule · **Ticket:** BW-06-C10 · **Milestone:** M6

## Purpose

One colour-group rule: query text, swatch from the group palette, move up or down, delete. The graph view's colour groups (BW-06-12) are a list of these; the first rule a node matches gives its colour.

## Props

| Prop       | Type                                  | Default  | Notes                                                                                                                                    |
| ---------- | ------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `query`    | `string`                              | required | `kind:`, `id:`, `label:` and bare words                                                                                                  |
| `token`    | `ColorToken`                          | required | From the group palette, `vizGroup1` to `vizGroup12`                                                                                      |
| `onChange` | `(query: string) => void`             | required | Each edit                                                                                                                                |
| `onMove`   | `(direction: 'up' \| 'down') => void` | required | Earlier rules win                                                                                                                        |
| `onRemove` | `() => void`                          | required |                                                                                                                                          |
| `error`    | `string`                              | –        | For the `error` state: why the query doesn't parse. The parser lives in `viz`, which `ui` can't import, so the view passes the reason in |

## States

| State   | Looks like                                      | Story     |
| ------- | ----------------------------------------------- | --------- |
| default | Swatch, small field, three small buttons        | `Default` |
| hover   | The hover fill on the row                       | `Hover`   |
| focus   | The field's ember leading edge                  | `Focus`   |
| error   | The field's danger line and the reason under it | `Error`   |

## Keyboard

Tab moves through the field, Move up, Move down and Remove; Enter or Space presses a button.

## Accessibility

The field is named `Colour group query`; an error sets `aria-invalid` and describes the field with the reason. The buttons are IconButtons with tooltips. The swatch is decorative; the query says what the group holds.

## Tokens used

`--hover-bg`, `--danger`, `--radius-control`, `--space-0`, `--space-1`, `--space-half`, `--icon-sm`, `--text-xs`, `--leading-ui`; the row's own group token.

## Do / don't

- Do: show the parser's reason as it is; it names the bad key.
- Don't: drop an invalid rule; keep it, marked, until the analyst fixes it.
