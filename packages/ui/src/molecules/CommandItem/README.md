# CommandItem

**Layer:** molecule · **Ticket:** BW-07-C15 · **Milestone:** M7

## Purpose

One row of the CommandPalette: a command, or a file.

## Props

| Prop       | Type                | Default  | Notes                                                    |
| ---------- | ------------------- | -------- | -------------------------------------------------------- |
| `title`    | `string`            | required | The command, or the name of the file                     |
| `marks`    | `readonly number[]` | –        | The letters that were typed, by their place in the title |
| `icon`     | `IconName`          | –        | For a command                                            |
| `path`     | `string`            | –        | For a file: says which glyph it has                      |
| `category` | `string`            | –        | The kind of command, or the folder the file is in        |
| `kbd`      | `readonly string[]` | –        | The keys that do the same                                |

## States

| State    | Looks like                                   | Story      |
| -------- | -------------------------------------------- | ---------- |
| default  | Muted title, faint category, keys at the end | `Default`  |
| active   | `--selection-bg` and full text               | `Active`   |
| disabled | `--opacity-disabled`                         | `Disabled` |

## Keyboard

None of its own: the list around it has the keys.

## Accessibility

A plain `div` that takes the role and the state the list gives it. A title or a folder that is cut has the whole of it as a tooltip.

## Tokens used

`--icon-md`, `--leading-ui`, `--opacity-disabled`, `--palette-item-height`, `--radius-control`, `--selection-bg`, `--space-2`, `--space-3`, `--text`, `--text-faint`, `--text-md`, `--text-muted`, `--text-sm`, `--weight-semibold`.

## Do / don't

- Do: put the name in `title` and the folder in `category`, so the name is the last to be cut.
- Don't: use it outside a palette; a list has ListRow.
