# Slider

**Layer:** atom · **Ticket:** BW-06-C05 · **Milestone:** M6

## Purpose

A Radix slider, single or range, for the confidence and time filters. Values read in Mono.

It wraps `@radix-ui/react-slider` (MIT, ADR-005). The look follows the replay's case clock (rugburn-client `case-workstation.css`, `.ws-clock`, at `33d4a49`): a 1px rail and a dot that turns ember when moved; see `docs/intake/replay-viz-components.md`.

## Props

| Prop       | Type                         | Default    | Notes                                                   |
| ---------- | ---------------------------- | ---------- | ------------------------------------------------------- |
| `value`    | `number \| [number, number]` | required   | A pair makes a range with two thumbs                    |
| `min`      | `number`                     | required   |                                                         |
| `max`      | `number`                     | required   |                                                         |
| `step`     | `number`                     | `0.01`     | One arrow-key press                                     |
| `onChange` | `(value) => void`            | required   | Gets a number, or a pair for a range                    |
| `label`    | `string`                     | required   | Shown beside the track; names the thumbs (`from`, `to`) |
| `format`   | `(value: number) => string`  | 2 decimals | How the shown value reads                               |
| `disabled` | `boolean`                    | `false`    | For the `disabled` state                                |

## States

| State    | Looks like                                                | Story      |
| -------- | --------------------------------------------------------- | ---------- |
| default  | Strong 1px rail, ember span, raised dot                   | `Default`  |
| hover    | The dot's edge brightens                                  | `Hover`    |
| focus    | Focus ring on the thumb                                   | `Focus`    |
| active   | The dot turns ember and grows, while it is moved          | `Active`   |
| disabled | Faint text and a faded track; keys and pointer do nothing | `Disabled` |

## Keyboard

Tab to a thumb. Arrow keys move one step; Page Up and Page Down move ten; Home and End go to the ends (Radix).

## Accessibility

Each thumb is a `slider` with its value, bounds and a name: the label, or `label from` and `label to` for a range. The value is also shown as text.

## Tokens used

`--border-strong`, `--border-width`, `--dot-size`, `--ember`, `--surface-2`, `--text`, `--text-muted`, `--text-faint`, `--font-mono`, `--numeric`, `--text-sm`, `--space-3`, `--control-sm`, `--control-md`, `--radius-pill`, `--focus-width`, `--focus-ring`, `--focus-offset`, `--opacity-disabled`, `--motion-panel`, `--ease`.

## Do / don't

- Do: give a format that names the unit (`60%`, `18h`).
- Don't: use it for a value that must be exact; give a number input for that.
