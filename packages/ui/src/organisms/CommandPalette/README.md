# CommandPalette

**Layer:** organism · **Ticket:** BW-07-C21 · **Milestone:** M7

## Purpose

Type a few letters, press Enter. Everything the workstation can do, and every file of the case, in one list.

The dialog is Radix and the list is cmdk (ADR-005, ADR-015). It only shows: whoever opens it does the finding.

## Props

| Prop            | Type                      | Default  | Notes                                                 |
| --------------- | ------------------------- | -------- | ----------------------------------------------------- |
| `open`          | `boolean`                 | required |                                                       |
| `onOpenChange`  | `(open) => void`          | required | Escape, a press outside, or a pick                    |
| `label`         | `string`                  | required | The name of the dialog, the field and the list        |
| `placeholder`   | `string`                  | required |                                                       |
| `query`         | `string`                  | required | Controlled                                            |
| `onQueryChange` | `(query) => void`         | required |                                                       |
| `groups`        | `readonly PaletteGroup[]` | required | What there is for the query, the best first           |
| `onPick`        | `(id) => void`            | required | Called once it is gone and focus is back where it was |
| `note`          | `string`                  | –        | Said in place of the list                             |

## States

| State   | Looks like                                    | Story     |
| ------- | --------------------------------------------- | --------- |
| default | The list, its first item chosen               | `Default` |
| active  | A few letters typed, and marked in each title | `Active`  |
| loading | A note                                        | `Loading` |
| empty   | A note that says nothing was found            | `Empty`   |
| error   | A note that says why it can't                 | `Error`   |

## Keyboard

| Key       | Does                             |
| --------- | -------------------------------- |
| Up, Down  | Choose, and go round at the ends |
| Home, End | The first, the last              |
| Enter     | Picks                            |
| Escape    | Closes it and changes nothing    |

## Accessibility

A dialog named by `label` with a combobox over a listbox. Focus stays in the field; the item Enter would pick is the active descendant. When it closes, focus goes back to where it was before anything is done. The note is a live region.

## Tokens used

`--border`, `--border-strong`, `--border-width`, `--font-ui`, `--palette-item-height`, `--palette-width`, `--radius-popover`, `--shadow-popover`, `--space-0`, `--space-1`, `--space-3`, `--space-4`, `--surface-3`, `--text`, `--text-faint`, `--text-lg`, `--text-muted`, `--text-xs`, `--titlebar-height`, `--z-palette`.

## Do / don't

- Do: put the best match first: it is the one Enter picks.
- Don't: open it over another dialog.
