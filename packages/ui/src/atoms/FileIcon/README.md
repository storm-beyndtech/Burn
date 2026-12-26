# FileIcon

**Layer:** atom · **Ticket:** BW-07-C01 · **Milestone:** M7

## Purpose

The glyph for a file or a folder, by what kind of file its path says it is.

A file has its glyph from Seti, the icons VS Code and Cursor start with, in the colour of its kind (ADR-046, proposed). The colours are tokens, so a theme sets them. `fileLook` in `@burn/icons` says which glyph and colour a path gets. A receipt has the receipt of the rest of Burn.

## Props

| Prop   | Type                 | Default  | Notes                                            |
| ------ | -------------------- | -------- | ------------------------------------------------ |
| `path` | `string`             | required | The path in the case; its ending says what it is |
| `kind` | `'file' \| 'folder'` | required | A folder is a folder whatever its name ends in   |
| `open` | `boolean`            | `false`  | A folder whose files show                        |
| `size` | `'sm' \| 'md'`       | `'md'`   | `--icon-sm` 14px, `--icon-md` 16px               |

## States

| State   | Looks like               | Story       |
| ------- | ------------------------ | ----------- |
| default | Its glyph and colour     | `Default`   |
| open    | A folder with its lid up | `AllStates` |

## Keyboard

None. It is never interactive on its own.

## Accessibility

Hidden: it always stands beside the file's name, which says the same.

## Tokens used

`--file-yellow`, `--file-blue`, `--file-green`, `--file-pink`, `--file-purple`, `--file-red`, `--file-orange`, `--file-grey`, `--text-muted`, `--kind-receipt`, `--icon-sm`, `--icon-md`, and those of Icon.

## Do / don't

- Do: add an ending in `file-icons/resolve.ts` when a case holds a new kind of file.
- Don't: use these colours anywhere else. On the map, the graph and in a pane, hue means money and light means proof.
