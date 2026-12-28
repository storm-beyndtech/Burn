# TextInput

**Layer:** atom · **Ticket:** BW-06-C03 · **Milestone:** M6

## Purpose

A single-line input.

Ported from the replay's note field (rugburn-client `case-workstation.css`, `.ws-note__text`, at `33d4a49`); see `docs/intake/replay-viz-components.md`.

## Props

| Prop          | Type                     | Default  | Notes                                               |
| ------------- | ------------------------ | -------- | --------------------------------------------------- |
| `value`       | `string`                 | required | Controlled                                          |
| `onChange`    | `(value, event) => void` | required | Called with the new text on every change            |
| `placeholder` | `string`                 | –        | Muted                                               |
| `size`        | `'sm' \| 'md'`           | `'md'`   | `--control-sm` (24px) or `--control-md` (28px) high |
| `iconStart`   | `IconName`               | –        | Faint, before the text, hidden from assistive tech  |
| `invalid`     | `boolean`                | `false`  | Danger line and `aria-invalid`                      |
| `disabled`    | `boolean`                | `false`  |                                                     |
| `aria-label`  | `string`                 | –        | The name when no visible label points at the field  |
| `onKeyDown`   | `(event) => void`        | –        | For a field that does something on Enter or Escape  |
| `ref`         | `Ref<HTMLInputElement>`  | –        | The input, to focus it                              |

## States

| State    | Looks like                                                 | Story      |
| -------- | ---------------------------------------------------------- | ---------- |
| default  | `--surface-0` field, `--border` hairline, 2px leading edge | `Default`  |
| hover    | `--border-strong` line                                     | `Hover`    |
| focus    | `--border-strong` line and the `--ember` leading edge      | `Focus`    |
| disabled | `--opacity-disabled`                                       | `Disabled` |
| error    | `--danger` line                                            | `Error`    |

## Keyboard

Standard text input. Tab moves in and out.

## Accessibility

A native `input type="text"`; name it with a `<label for>` or `aria-label`. Invalid sets `aria-invalid`; pair it with text that says why (ColorGroupRow does, through `aria-describedby`). Focus shows on the field's own line and edge rather than an outline, as the replay does, and the edge meets the 3:1 focus contrast on the base surface.

## Tokens used

`--icon-gap`, `--space-0`, `--space-2`, `--border-width`, `--border`, `--border-strong`, `--radius-control`, `--surface-0`, `--text`, `--text-muted`, `--font-ui`, `--text-sm`, `--text-md`, `--leading-ui`, `--control-sm`, `--control-md`, `--ember`, `--danger`, `--opacity-disabled`.

## Do / don't

- Do: say why a value is invalid, next to the field.
- Don't: use it for search with a clear button and keys; that is SearchField (BW-07-C14).
