# IconButton

**Layer:** atom · **Ticket:** BW-06-C02 · **Milestone:** M6

## Purpose

A square icon-only button. `label` is required and drives the tooltip and aria-label.

Ported from the replay's `.ws-icon` (rugburn-client `case-workstation.css` at `33d4a49`); see `docs/intake/replay-viz-components.md`.

## Props

| Prop       | Type              | Default  | Notes                                                    |
| ---------- | ----------------- | -------- | -------------------------------------------------------- |
| `icon`     | `IconName`        | required | A role from the icon registry                            |
| `label`    | `string`          | required | Accessible name and tooltip                              |
| `kbd`      | `string[]`        | –        | Keys that do the same thing, shown in the tooltip        |
| `size`     | `'sm' \| 'md'`    | `'md'`   | `--control-sm` (24px) or `--control-md` (28px)           |
| `pressed`  | `boolean`         | –        | Given, the button is a toggle and reports `aria-pressed` |
| `loading`  | `boolean`         | `false`  | Busy: focusable, does nothing, `aria-busy`               |
| `disabled` | `boolean`         | `false`  | Focusable so the tooltip can be read; does nothing       |
| `onClick`  | `(event) => void` | –        | Not called while disabled or loading                     |

## States

| State    | Looks like                                                        | Story      |
| -------- | ----------------------------------------------------------------- | ---------- |
| default  | Muted icon, no fill                                               | `Default`  |
| hover    | `--text` on `--hover-bg`                                          | `Hover`    |
| focus    | 1px `--focus-ring`                                                | `Focus`    |
| active   | `--text` on `--active-bg`, while pressed and while a toggle is on | `Active`   |
| disabled | `--opacity-disabled`; hover changes nothing                       | `Disabled` |
| loading  | Nothing for `--loading-delay`, then the icon breathes             | `Loading`  |

## Keyboard

| Key           | Does                                  |
| ------------- | ------------------------------------- |
| Tab           | Focuses it; the tooltip opens at once |
| Enter / Space | Runs it                               |

## Accessibility

A `button` named by `label`. Disabled and loading use `aria-disabled` rather than `disabled`, so the button stays in the tab order and its tooltip can still be read; loading adds `aria-busy`. A toggle reports `aria-pressed`. With reduced motion the busy icon stays dim instead of breathing.

## Tokens used

`--space-0`, `--radius-control`, `--text-muted`, `--text`, `--hover-bg`, `--active-bg`, `--control-sm`, `--control-md`, `--focus-width`, `--focus-ring`, `--focus-offset`, `--opacity-disabled`, `--motion-panel`, `--ease`, `--loading-delay`.

## Do / don't

- Do: give every one a label that says what it does.
- Don't: put text inside it; that is a Button (BW-07-C05).
