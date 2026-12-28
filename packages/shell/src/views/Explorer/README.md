# Explorer

**Layer:** view · **Ticket:** BW-07-C23 · **Milestone:** M7

## Purpose

The case's files as a tree, from the active CaseSource.

Folders come first and names count as a person does (`WAL-2` before `WAL-10`). A shut folder says how many files it holds.

## Props

| Prop       | Type                                          | Default       | Notes                                                              |
| ---------- | --------------------------------------------- | ------------- | ------------------------------------------------------------------ |
| `source`   | `Pick<CaseSource, 'list' \| 'watch'> \| null` | required      | Null while the case loads                                          |
| `error`    | `string \| null`                              | `null`        | Why the case couldn't be read                                      |
| `stateKey` | `string`                                      | required      | Its open folders and its place are kept under this                 |
| `shown`    | `string`                                      | –             | The path of the file on screen; its folders open, and it is marked |
| `onOpen`   | `(item, { pin }) => void`                     | required      | Goes to the openers registry (BW-07-09)                            |
| `store`    | `ViewStateStore`                              | the session's | For tests and stories                                              |

## States

| State   | Looks like                                                 | Story                |
| ------- | ---------------------------------------------------------- | -------------------- |
| default | The tree                                                   | `Default`            |
| loading | Skeleton rows                                              | `Loading`            |
| empty   | `No files in this case`                                    | `Empty`              |
| error   | What failed, the error to copy, and a retry if it can help | `ErrorStory` (Error) |

There is always a case open today, so 17-guided-mode's `No case open`, with its two buttons, comes with opening a folder (M16).

## Keyboard

Those of FileTree.

## Accessibility

A group named Explorer that holds one tree named Files.

## Tokens used

`--text`, `--space-3`, `--space-4`.

## Do / don't

- Do: open a file through `onOpen`, so the registry chooses the viewer.
- Don't: read a file here. The viewer reads it, once it is on screen.
