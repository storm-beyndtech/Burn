# SectionHeader

**Layer:** molecule · **Ticket:** BW-06-C06 · **Milestone:** M6

## Purpose

A collapsible header for sidebar and inspector sections, with an action slot.

The look is the replay's drawer section heading (rugburn-client `case-workstation.css`, `.ws-drawer__section h3`, at `33d4a49`); see `docs/intake/replay-viz-components.md`.

## Props

| Prop        | Type         | Default  | Notes                                      |
| ----------- | ------------ | -------- | ------------------------------------------ |
| `title`     | `string`     | required | Shown upper-case; truncates                |
| `collapsed` | `boolean`    | `false`  | Closed: the chevron points right           |
| `onToggle`  | `() => void` | required | The whole heading is the toggle            |
| `actions`   | `ReactNode`  | –        | IconButtons at the end, outside the toggle |
| `count`     | `number`     | –        | At the end of the row; `0` is shown        |
| `controls`  | `string`     | –        | The body's id, for `aria-controls`         |

## States

| State   | Looks like                                                         | Story     |
| ------- | ------------------------------------------------------------------ | --------- |
| default | Muted, tracked-out mono capitals, the count at the end             | `Default` |
| hover   | The title comes to the foreground, with a chevron                  | `Hover`   |
| focus   | The focus ring around the toggle                                   | `Focus`   |
| active  | Toggled closed: the chevron points right; pressed, the active fill | `Active`  |

## Keyboard

Tab to the toggle; Enter or Space opens or closes the section. Actions are separate Tab stops.

## Accessibility

A level-3 heading holding a button with `aria-expanded` (and `aria-controls` when given), the disclosure pattern. The chevron is decorative.

## Tokens used

`--space-1`, `--control-md`, `--space-0`, `--space-2`, `--radius-control`, `--text-muted`, `--font-mono`, `--text-xs`, `--weight-semibold`, `--text-faint`, `--motion-fast`, `--ease`, `--weight-regular`, `--numeric`, `--text`, `--focus-width`, `--focus-ring`, `--focus-offset`, `--space-half`.

## Do / don't

- Do: keep titles to a word or two; the count says how many.
- Don't: put the actions inside the toggle; a click there must not close the section.
