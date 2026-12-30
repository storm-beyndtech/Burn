# CodeViewer

**Layer:** viewer · **Ticket:** BW-09-C18 · **Milestone:** M9

## Purpose

CodeMirror 6 read-only (editable for notes later) with the token theme and folding.

## Props

| Prop       | Type                     | Default  | Notes                                                                               |
| ---------- | ------------------------ | -------- | ----------------------------------------------------------------------------------- |
| `title`    | `string`                 | required | The file's name: the pane's title, and the text's accessible name                   |
| `text`     | `string`                 | required | The file as it is, never reformatted                                                |
| `language` | `CodeLanguage`           | `'text'` | Its colours. JSON, Python, JavaScript and TypeScript also fold                      |
| `readOnly` | `boolean`                | `true`   |                                                                                     |
| `bare`     | `boolean`                | `false`  | Only the text, for a few lines inside another pane: no title, line numbers or folds |
| `untitled` | `boolean`                | `false`  | No header, under one that another viewer shows                                      |
| `place`    | `{ line?: number }`      | –        | The line to bring into view and mark, counted from 1. A new object goes there again |
| `onChange` | `(text: string) => void` | –        | Called with the whole text after an edit                                            |
| `loading`  | `boolean`                | `false`  | Holds the place                                                                     |
| `error`    | `string`                 | –        | The error itself. It shows over `loading` and the text                              |
| `onRetry`  | `() => void`             | –        | Leave it out when trying again can't help                                           |

**Languages** (`languages.ts`, ADR-056): JSON, Python, JavaScript, TypeScript, SQL, shell, PowerShell, HTML and XML, CSS, YAML, TOML and Rust, by the file's ending. Any other file is plain text. A code block in a note takes the same colours, by the name the note gives it.

`CodeTab` is the viewer in a tab, as the registry has it. It takes any file no other viewer does, and says so when one isn't UTF-8 text. A `.gz` opens as the file inside it; one with several files inside (`.tar.gz`) says so.

## States

| State     | Looks like                                                          | Story                |
| --------- | ------------------------------------------------------------------- | -------------------- |
| default   | The text with line numbers, wrapped to the pane                     | `Default`            |
| folded    | Each list and object inside the outermost one is a `…`              | `AllStates`          |
| at a line | The line asked for on the selection fill, in the middle of the pane | –                    |
| editable  | The same, with a caret                                              | `AllStates`          |
| empty     | `This file is empty`                                                | `Empty`              |
| error     | `The file couldn't be read`, the error to copy, and a retry         | `ErrorStory` (Error) |
| loading   | Skeleton rows                                                       | `Loading`            |

## Keyboard

Tab reaches the fold buttons, then the text, and leaves it again. Where blocks fold, `Ctrl+Shift+[` folds at the caret and `Ctrl+Shift+]` unfolds.

## Accessibility

An article named by the file. The text is a text box with the same name, marked read-only unless it can be edited. The line numbers and fold marks are hidden from a screen reader; the buttons do the same as the marks.

## Tokens used

`--text`, `--space-1`, `--radius-control`, `--surface-2`.

## Do / don't

- Do: show the file's own text. A reformatted receipt isn't the one its digest is of.
- Don't: show bytes that aren't text with holes in them.
