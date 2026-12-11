# StatusBarItem

**Layer:** molecule · **Ticket:** BW-03-C04 · **Milestone:** M3

## Purpose

Icon plus text in the status bar, optionally clickable, with a tooltip.

Replay first (ADR-027): it speaks in the voice of the replay's `.ws-status` line, a muted mono read-out sitting flat on the bar. A clickable item takes the replay's `.ws-icon` hover (foreground on the hover fill).

## Props

| Prop       | Type                | Default  | Notes                                                                 |
| ---------- | ------------------- | -------- | --------------------------------------------------------------------- |
| `icon`     | `IconName`          | none     | A role from `@burn/icons`, drawn at `--icon-sm` before the text       |
| `children` | `ReactNode`         | required | A few words or a count; one line, ending in an ellipsis when squeezed |
| `tooltip`  | `ReactNode`         | none     | Shown after `--tooltip-delay` on hover, and at once on focus          |
| `onClick`  | `MouseEventHandler` | none     | Given, the item is a `<button>`; without it, a `<span>` read-out      |

Other button attributes pass through. An item that opens a menu sets `aria-haspopup` and `aria-expanded`.

## States

| State   | Looks like                                                   | Story     |
| ------- | ------------------------------------------------------------ | --------- |
| default | `--text-muted` mono text on the bar                          | `Default` |
| hover   | `--hover-bg` fill, text in `--text` (clickable items only)   | `Hover`   |
| focus   | `--focus-width` `--focus-ring` inset, tooltip open           | `Focus`   |
| active  | `--active-bg` fill while pressed, and while its menu is open | `Active`  |

`AllStates` shows a read-out, items with and without an icon, and an item with its menu open.

## Keyboard

| Key          | Does                                         |
| ------------ | -------------------------------------------- |
| Tab          | Moves to a clickable item; its tooltip opens |
| Enter, Space | Runs `onClick`                               |
| Escape       | Closes the tooltip                           |

A read-out without `onClick` is not in the tab order.

## Accessibility

A clickable item is a native button named by its text; the icon is hidden. A read-out's tooltip opens on hover only, so put nothing in a read-out's tooltip that is not also somewhere reachable. `--text-muted` meets 4.5:1 on `--surface-0` in every built-in theme (04 contrast rules).

## Tokens used

`--icon-gap`, `--space-0`, `--space-1`, `--text-muted`, `--text`, `--font-mono`, `--text-xs`, `--numeric`, `--leading-ui`, `--hover-bg`, `--active-bg`, `--focus-width`, `--focus-ring`, `--focus-offset`, plus Icon's and Tooltip's.

## Do / don't

- Do: keep the text short; the bar is one line and every item shares it.
- Do: pair a status icon with words (`2 gaps`), never the icon alone.
- Don't: put an item anywhere but the status bar; a toolbar control is an IconButton.
