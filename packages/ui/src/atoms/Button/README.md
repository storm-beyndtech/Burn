# Button

**Layer:** atom · **Ticket:** BW-07-C05 · **Milestone:** M7

## Purpose

A text button.

`secondary` is the replay's `.ws-pane__action`. See `docs/intake/replay-viz-components.md`.

## Props

| Prop                   | Type                                              | Default  | Notes                                          |
| ---------------------- | ------------------------------------------------- | -------- | ---------------------------------------------- |
| `variant`              | `'primary' \| 'secondary' \| 'ghost' \| 'danger'` | required | At most one `primary` in view                  |
| `size`                 | `'sm' \| 'md'`                                    | `'md'`   | `--control-sm` (24px) or `--control-md` (28px) |
| `iconStart`, `iconEnd` | `IconName`                                        | –        | A small icon on either side                    |
| `loading`              | `boolean`                                         | `false`  | Busy: focusable, does nothing, `aria-busy`     |
| `disabled`             | `boolean`                                         | `false`  | Focusable, does nothing                        |
| `onClick`              | `(event) => void`                                 | –        | Not called while disabled or loading           |

## States

| State    | Looks like                                                                        | Story      |
| -------- | --------------------------------------------------------------------------------- | ---------- |
| default  | `primary` filled, `secondary` in a hairline, `ghost` bare, `danger` in its colour | `Default`  |
| hover    | The foreground and the strong line, or a fill                                     | `Hover`    |
| focus    | 1px `--focus-ring`                                                                | `Focus`    |
| active   | `--active-bg` while pressed; the story shows `primary`                            | `Active`   |
| disabled | `--opacity-disabled`; hover changes nothing                                       | `Disabled` |
| loading  | Nothing for `--loading-delay`, then its words breathe                             | `Loading`  |

## Keyboard

| Key           | Does       |
| ------------- | ---------- |
| Tab           | Focuses it |
| Enter / Space | Runs it    |

## Accessibility

A native `button` named by its text; its icons are hidden. Disabled and loading use `aria-disabled`, as IconButton does, so it stays in the tab order. It is always `type="button"`.

## Tokens used

`--icon-gap`, `--border-width`, `--radius-control`, `--text-muted`, `--text`, `--text-sm`, `--leading-ui`, `--control-sm`, `--control-md`, `--space-0`, `--space-2`, `--space-3`, `--accent`, `--accent-fg`, `--accent-hover`, `--weight-semibold`, `--border`, `--border-strong`, `--danger`, `--danger-bg`, `--hover-bg`, `--active-bg`, `--focus-width`, `--focus-ring`, `--focus-offset`, `--opacity-disabled`, `--motion-panel`, `--ease`, `--loading-delay`.

## Do / don't

- Do: say what happens, as a verb: Verify, Copy error.
- Don't: use it for an icon alone; that is an IconButton.
