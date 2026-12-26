# Icon

**Layer:** atom · **Ticket:** BW-03-C03 · **Milestone:** M3

## Purpose

Renders a UI icon by name from the icon registry. This is the only way to draw a UI icon.

## Props

| Prop    | Type                                                                                           | Default     | Notes                                                                                                         |
| ------- | ---------------------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------- |
| `name`  | `IconName`                                                                                     | required    | A role from `@burn/icons` (06-icons); an unknown name is a type error                                         |
| `size`  | `'sm' \| 'md' \| 'lg' \| 'activity'`                                                           | `'md'`      | `--icon-sm` 14px in dense rows, `--icon-md` 16px, `--icon-lg` 20px, `--icon-activity` 24px in the ActivityBar |
| `tone`  | `'default' \| 'active' \| 'faint' \| 'accent' \| 'danger' \| 'warning' \| 'success' \| 'info'` | `'default'` | `--icon-fg`, `--icon-fg-active`, `--text-faint`, then the accent and status colours                           |
| `label` | `string`                                                                                       | none        | Omitted, the icon is `aria-hidden`; given, it is `role="img"` with that name                                  |

## States

| State    | Looks like                  | Story      |
| -------- | --------------------------- | ---------- |
| default  | The glyph in `--icon-fg`    | `Default`  |
| disabled | The glyph in `--text-faint` | `Disabled` |

`AllStates` shows every registered role at each size, and every tone.

## Keyboard

None. An icon is never interactive on its own; wrap it in IconButton.

## Accessibility

Decorative icons are hidden. An icon that carries meaning on its own (a warning beside a value) gets a `label`. Icon colours meet 3:1 on every surface (04 contrast rules).

## Tokens used

`--icon-sm`, `--icon-md`, `--icon-lg`, `--icon-activity`, `--icon-fg`, `--icon-fg-active`, `--text-faint`, `--accent`, `--danger`, `--warning`, `--success`, `--info`

## Do / don't

- Do: name icons by role (`explorer`), and add a role in `@burn/icons` when none fits.
- Don't: import an icon library anywhere (lint fence).
- Don't: use an icon as the only signal for status; pair it with words.
