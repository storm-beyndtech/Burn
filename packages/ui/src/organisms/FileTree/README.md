# FileTree

**Layer:** organism · **Ticket:** BW-07-C20 · **Milestone:** M7

## Purpose

A tree of files that draws only the rows in view, moved through with the keys of VS Code and a type-ahead.

It is our own code (ADR-046, proposed). The open folders a row is in stay at the top while it is scrolled, up to five of them, and lines show how deep each row is while the pointer is over the tree. `rows.ts` holds what can be tested without a screen: which rows are open, and where each key goes.

## Props

| Prop               | Type                                      | Default  | Notes                                                                |
| ------------------ | ----------------------------------------- | -------- | -------------------------------------------------------------------- |
| `nodes`            | `readonly TreeNode[]`                     | required | In the order shown. A folder may give `count`, the files it holds    |
| `label`            | `string`                                  | required | The tree's accessible name                                           |
| `expanded`         | `ReadonlySet<string>`                     | required | The paths of the open folders                                        |
| `onExpandedChange` | `(expanded: ReadonlySet<string>) => void` | required |                                                                      |
| `selected`         | `string`                                  | –        | The file on screen now. It comes into view once its folders are open |
| `onOpen`           | `(path, { pin }) => void`                 | required | `pin` is false for a look, and true to keep it                       |
| `viewportRef`      | `Ref<HTMLDivElement>`                     | –        | The element that scrolls, to keep its place while the tree is away   |

## States

| State   | Looks like                                     | Story     |
| ------- | ---------------------------------------------- | --------- |
| default | Folders shut                                   | `Default` |
| hover   | `--hover-bg`, and how much a folder holds      | `Hover`   |
| focus   | A ring on the row the keys are on              | `Focus`   |
| active  | The file on screen has the fill and ember edge | `Active`  |

Loading, an empty case and a failure belong to the view around it (Explorer).

## Keyboard

| Key                 | Does                                                                       |
| ------------------- | -------------------------------------------------------------------------- |
| Tab                 | Goes to the tree, on the file on screen, and leaves it again               |
| Up / Down           | The row above or below                                                     |
| Page Up / Page Down | A screen of rows                                                           |
| Home / End          | The first or last row                                                      |
| Right               | Opens a folder, then goes into it                                          |
| Left                | Shuts a folder, or goes out to the one the row is in                       |
| Enter               | Opens a file to keep; opens or shuts a folder                              |
| Space               | Looks at a file; opens or shuts a folder                                   |
| Letters             | The next name that starts with them; one letter again and again goes round |

The ring shows once a key is used, and not for the pointer.

## Accessibility

A `tree` that has the focus itself and names the row with `aria-activedescendant`. Each row says its level, its place and how many are beside it, though most of them aren't drawn. Shutting the folder the keys are in moves them to that folder.

## Performance

A row is `--row-height` tall, so the ones in view are a slice of a list. Ten thousand files draw as few rows as ten do (08-guardrails: scroll p95 ≤ 16.7 ms).

## Tokens used

`--row-height`, `--space-2`, `--surface-1`, `--border`, and those of TreeRow and ScrollArea.

## Do / don't

- Do: give it a parent with a height; it fills it.
- Don't: sort in here. The order of `nodes` is the order shown.
