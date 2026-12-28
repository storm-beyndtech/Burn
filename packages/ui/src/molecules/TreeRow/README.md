# TreeRow

**Layer:** molecule · **Ticket:** BW-07-C07 · **Milestone:** M7

## Purpose

One row of the tree: indent, a chevron or a FileIcon, the name, and what stands at the end when it is asked.

It has the size and shape of a row in VS Code and Cursor: 22px, edge to edge, a file's glyph in the column of the chevrons. Its fills and the 2px ember edge are ListRow's, which come from the replay's case list (`.ws-pane li button[data-active]`).

## Props

| Prop          | Type                 | Default  | Notes                                                                            |
| ------------- | -------------------- | -------- | -------------------------------------------------------------------------------- |
| `depth`       | `number`             | required | 0 at the top; each step is `--tree-indent`                                       |
| `label`       | `string`             | required | The name; a long one is cut before its last letters, and is whole in its tooltip |
| `path`        | `string`             | required | Says what kind of file it is                                                     |
| `kind`        | `'file' \| 'folder'` | required | Only a folder has a chevron                                                      |
| `expanded`    | `boolean`            | `false`  | A folder whose files show                                                        |
| `selected`    | `boolean`            | `false`  | The file on screen now                                                           |
| `focused`     | `boolean`            | `false`  | Where the keys are, while the tree has the focus                                 |
| `decorations` | `ReactNode`          | –        | A count or a mark, never cut. It shows for the pointer and the keys              |

## States

| State   | Looks like                              | Story     |
| ------- | --------------------------------------- | --------- |
| default | No fill                                 | `Default` |
| hover   | `--hover-bg`                            | `Hover`   |
| focus   | 1px `--focus-ring`                      | `Focus`   |
| active  | `--selection-bg` and the `--ember` edge | `Active`  |

## Keyboard

None of its own: the tree has the focus and the keys (FileTree).

## Accessibility

A `treeitem` with its level, whether it is open and whether it is the one on screen. It belongs inside a `tree`. Other attributes pass through.

## Tokens used

`--row-height`, `--space-1`, `--space-2`, `--space-3`, `--space-half`, `--tree-indent`, `--icon-md`, `--border-width`, `--text`, `--text-muted`, `--text-faint`, `--text-md`, `--text-xs`, `--leading-ui`, `--numeric`, `--hover-bg`, `--active-bg`, `--selection-bg`, `--ember`, `--focus-width`, `--focus-ring`, `--focus-offset`.

The lines that show how deep a row is have no colour until the tree gives them one, as `--tree-guide`.

## Do / don't

- Do: keep `decorations` to one short figure.
- Don't: put a control inside it: the whole row is one target.
