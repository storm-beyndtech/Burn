# CsvViewer

**Layer:** viewer · **Ticket:** BW-09-C21 · **Milestone:** M9

## Purpose

A CSV or TSV file as a table: every value as the file has it, addresses by their ends, and what the case knows a click away.

## Props

| Prop      | Type                         | Default  | Notes                                                               |
| --------- | ---------------------------- | -------- | ------------------------------------------------------------------- |
| `path`    | `string`                     | required | The pane's title                                                    |
| `text`    | `string`                     | required | The file as it is                                                   |
| `links`   | `CaseLinks`                  | –        | What the values name. Leave it out while the case loads             |
| `onOpen`  | `(item: ViewerItem) => void` | required | Called with a file, or a node of the graph to pick                  |
| `place`   | `{ line?: number }`          | –        | The line to bring into view and mark. A new object goes there again |
| `loading` | `boolean`                    | `false`  | Holds the place                                                     |
| `error`   | `string`                     | –        | The error itself                                                    |
| `onRetry` | `() => void`                 | –        | Leave it out when trying again can't help                           |

`TableTab` is the viewer in a tab, as the registry has it. `table.ts` reads the records and says what a column holds.

## States

| State       | Looks like                                         | Story                |
| ----------- | -------------------------------------------------- | -------------------- |
| default     | The table, with each row's line in the file        | `Default`            |
| sorted      | The arrow on the column                            | `AllStates`          |
| not a table | The file's own text, and why, beside the path      | `AllStates`          |
| empty       | `This file is empty`                               | `Empty`              |
| error       | `The file couldn't be read`, the error and a retry | `ErrorStory` (Error) |
| loading     | Skeleton rows                                      | `Loading`            |

## Keyboard

As DataTable. A value that names something is a button.

## Accessibility

An article named by the file, holding a table with the same name.

## Tokens used

`--text`, `--text-faint`, `--space-half`, `--focus-width`, `--focus-ring`, `--focus-offset`.

## Do / don't

- Do: leave a number as it is written. Rounded or with separators, it isn't the file's.
- Don't: guess at a file with a quote left open. Say so, and show its text.
