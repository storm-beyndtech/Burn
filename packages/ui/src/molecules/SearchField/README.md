# SearchField

**Layer:** molecule · **Ticket:** BW-07-C14 · **Milestone:** M7

## Purpose

A field to search with. It says what it searches, and empties in one press.

## Props

| Prop        | Type                    | Default  | Notes                                                                          |
| ----------- | ----------------------- | -------- | ------------------------------------------------------------------------------ |
| `value`     | `string`                | required | Controlled                                                                     |
| `onChange`  | `(value) => void`       | required | On every change, and with `""` when emptied                                    |
| `label`     | `string`                | required | The name, and the placeholder                                                  |
| `kbd`       | `readonly string[]`     | –        | The keys that come here, shown while it is empty; only where the field is wide |
| `invalid`   | `boolean`               | `false`  | What was typed can't be searched for                                           |
| `onKeyDown` | `(event) => void`       | –        | Keys the field has no use for: Enter, the arrows                               |
| `ref`       | `Ref<HTMLInputElement>` | –        | The input, to focus it                                                         |

## States

| State   | Looks like                            | Story     |
| ------- | ------------------------------------- | --------- |
| default | A TextInput with a glass at its start | `Default` |
| hover   | TextInput's                           | `Hover`   |
| focus   | TextInput's                           | `Focus`   |
| active  | Words in it, and a cross at its end   | `Active`  |
| error   | TextInput's danger line               | `Error`   |

## Keyboard

| Key    | Does                                                                             |
| ------ | -------------------------------------------------------------------------------- |
| Escape | Empties it. When there is nothing to empty, the key goes on to what is around it |

## Accessibility

A `search` landmark around a text input named by `label`. The cross is a button named Clear, and focus goes back to the field after it. How a search is going is said beside the results, not here.

## Tokens used

`--space-2`, `--space-8`, `--space-half`.

## Do / don't

- Do: say in `label` what is searched.
- Don't: start a search in it. It hands over the words; the view does the finding.
