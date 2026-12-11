# ThemeOption

**Layer:** molecule · **Ticket:** BW-03-C05 · **Milestone:** M3

## Purpose

A row in the theme picker: swatch strip, name and polarity.

## Props

| Prop       | Type                | Default  | Notes                                                                           |
| ---------- | ------------------- | -------- | ------------------------------------------------------------------------------- |
| `themeId`  | `string`            | required | Set on the swatch strip as `data-theme-scope`                                   |
| `name`     | `string`            | required | The theme's name, truncated to one line                                         |
| `polarity` | `'dark' \| 'light'` | required | Shown as "Dark" or "Light"                                                      |
| `swatches` | `ColorToken[]`      | required | The colours to sample, in order, each read from the theme in scope on the strip |
| `selected` | `boolean`           | `false`  | The theme in use; sets `aria-selected`                                          |

The row is focusable but outside the tab order (`tabIndex={-1}`), since the picker moves focus between rows. Other `div` attributes pass through, so the picker sets `id` and its handlers.

## Theme scope

The strip shows another theme's colours, but `ui` can't import `themes` (03-folder-structure). Whoever shows a ThemeOption gives each theme's colour variables to `[data-theme-scope=<id>]`: the theme picker in the app (BW-03-07), and `apps/workshop/.storybook/preview.tsx` in stories. Without that, the strip samples the theme in use.

## States

| State   | Looks like                                                       | Story     |
| ------- | ---------------------------------------------------------------- | --------- |
| default | The strip on its own theme's `--surface-0`, the name in `--text` | `Default` |
| hover   | `--hover-bg` fill                                                | `Hover`   |
| focus   | `--focus-width` `--focus-ring` inset                             | `Focus`   |
| active  | The theme in use: `--selection-bg`; `--active-bg` while pressed  | `Active`  |

`AllStates` lists the built-in themes as the picker does, Burn Dark in use.

## Keyboard

The row has none of its own: it is an option in the picker's listbox, and the picker moves focus between rows (arrows preview, Enter commits, Escape reverts; BW-03-07).

## Accessibility

`role="option"` with `aria-selected`, named by its text ("Rugburn Light Light"). It must sit in a `role="listbox"`. The strip is `aria-hidden`: the name carries the meaning.

## Tokens used

`--space-half`, `--space-1`, `--space-2`, `--control-md`, `--text`, `--hover-bg`, `--selection-bg`, `--active-bg`, `--focus-width`, `--focus-ring`, `--focus-offset`, `--border-width`, `--border`, `--radius-control`, `--surface-0`, plus Swatch's and Text's.

## Do / don't

- Do: pass the same `swatches` to every row, so the themes compare side by side.
- Don't: show a ThemeOption without supplying its theme scope; every strip would look alike.
