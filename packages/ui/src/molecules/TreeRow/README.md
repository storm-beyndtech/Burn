# TreeRow

**Layer:** molecule · **Ticket:** BW-07-C07 · **Milestone:** M7

## Purpose

One row of the tree: indent, chevron, FileIcon, the name with its ending quieter, and what stands at the end.

Its fills and the 2px ember edge are ListRow's, which come from the replay's case list (`.ws-pane li button[data-active]`). It is shorter, because a case has hundreds.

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
| `decorations` | `ReactNode`          | –        | A count or a mark, never cut                                                     |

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

`--control-md`, `--space-2`, `--space-3`, `--tree-indent`, `--icon-gap`, `--icon-sm`, `--radius-control`, `--text`, `--text-muted`, `--text-faint`, `--text-md`, `--text-xs`, `--leading-ui`, `--numeric`, `--hover-bg`, `--active-bg`, `--selection-bg`, `--space-half`, `--ember`, `--focus-width`, `--focus-ring`, `--focus-offset`.

## Do / don't

- Do: keep `decorations` to one short figure.
- Don't: put a control inside it: the whole row is one target.
