# Swatch

**Layer:** atom · **Ticket:** BW-03-C01 · **Milestone:** M3

## Purpose

A colour sample for the theme picker and legends.

## Props

| Prop    | Type                                         | Default    | Notes                                                                 |
| ------- | -------------------------------------------- | ---------- | --------------------------------------------------------------------- |
| `token` | `ColorToken`                                 | required   | Any colour token from `@burn/tokens`; the swatch reads `var(--token)` |
| `size`  | `'sm' \| 'md'`                               | `'md'`     | `--icon-sm` (14px) or `--icon-md` (16px)                              |
| `shape` | `'square' \| 'circle' \| 'line' \| 'dashes'` | `'square'` | `line` is a 2px legend stroke, `dashes` a broken one                  |

## States

| State   | Looks like                                               | Story     |
| ------- | -------------------------------------------------------- | --------- |
| default | The token's colour with a `--border` hairline (not line) | `Default` |

`AllStates` shows every shape at both sizes.

## Keyboard

None. A swatch is not interactive.

## Accessibility

Always `aria-hidden`: colour is never the only signal, so the swatch sits next to a name (a theme, a legend entry) that carries the meaning.

## Theme scope

The colour comes from the nearest element that sets the token. To show another theme's colours (the theme picker), put the swatches inside an element that sets that theme's variables, such as ThemeOption's strip with `data-theme-scope`.

## Tokens used

`--icon-sm`, `--icon-md`, `--space-half`, `--border-width`, `--border`, `--radius-control`, `--radius-pill`, and the colour token it names.

## Do / don't

- Do: pair every swatch with text.
- Don't: use a swatch as a status dot; that is StatusDot.
