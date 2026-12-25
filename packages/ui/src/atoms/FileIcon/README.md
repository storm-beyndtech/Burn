# FileIcon

**Layer:** atom · **Ticket:** BW-07-C01 · **Milestone:** M7

## Purpose

The glyph for a file or a folder, by what kind of file its path says it is.

It draws from the one icon set, in the theme's icon colour (ADR-046, proposed). `fileGlyph` in `@burn/icons` says which glyph a path gets.

## Props

| Prop   | Type                 | Default  | Notes                                            |
| ------ | -------------------- | -------- | ------------------------------------------------ |
| `path` | `string`             | required | The path in the case; its ending says what it is |
| `kind` | `'file' \| 'folder'` | required | A folder is a folder whatever its name ends in   |
| `open` | `boolean`            | `false`  | A folder whose files show                        |
| `size` | `'sm' \| 'md'`       | `'sm'`   | `--icon-sm` 14px in rows, `--icon-md` 16px       |

## States

| State   | Looks like               | Story       |
| ------- | ------------------------ | ----------- |
| default | The glyph in `--icon-fg` | `Default`   |
| open    | A folder with its lid up | `AllStates` |

## Keyboard

None. It is never interactive on its own.

## Accessibility

Hidden: it always stands beside the file's name, which says the same.

## Tokens used

Those of Icon: `--icon-sm`, `--icon-md`, `--icon-fg`.

## Do / don't

- Do: add an ending in `file-icons/resolve.ts` when a case holds a new kind of file.
- Don't: colour it. Hue means money, and light means proof.
