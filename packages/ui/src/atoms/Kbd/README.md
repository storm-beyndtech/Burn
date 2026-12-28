# Kbd

**Layer:** atom · **Ticket:** BW-07-C06 · **Milestone:** M7

## Purpose

Keys that do what stands beside them, one chip a key.

## Props

| Prop   | Type                | Default  | Notes                                                 |
| ------ | ------------------- | -------- | ----------------------------------------------------- |
| `keys` | `readonly string[]` | required | As the keybindings name them: `["Mod", "Shift", "F"]` |

## States

| State   | Looks like                       | Story     |
| ------- | -------------------------------- | --------- |
| default | Faint mono chips with a hairline | `Default` |

## Keyboard

None. It shows keys and takes none.

## Accessibility

A `kbd` for each key, read as text. `Mod` is `Ctrl`, or `⌘` on a Mac, and the arrows are signs, so what it says is what is on the keyboard.

## Tokens used

`--border`, `--border-width`, `--font-mono`, `--leading-ui`, `--radius-control`, `--space-0`, `--space-1`, `--space-half`, `--text-muted`, `--text-xs`.

## Do / don't

- Do: give it the keys the keybindings have, so the two can't differ.
- Don't: use it for a label; that is Badge.
