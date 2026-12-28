# Search

**Layer:** view · **Ticket:** BW-07-C24 · **Milestone:** M7

## Purpose

Words, an address or an amount, found in every file of the open case.

Notes come first, then the rest. It shows what it has while it goes on, five lines a file and the rest behind "more". Packed `.gz` files are read too. It always says which files it could not search, so a "nothing" can be trusted.

## Props

| Prop       | Type                                                    | Default       | Notes                                             |
| ---------- | ------------------------------------------------------- | ------------- | ------------------------------------------------- |
| `source`   | `Pick<CaseSource, 'list' \| 'read' \| 'watch'> \| null` | required      | Null while the case loads                         |
| `error`    | `string \| null`                                        | `null`        | Why the case couldn't be read                     |
| `stateKey` | `string`                                                | required      | What was typed is kept under this                 |
| `onOpen`   | `(item, { pin }) => void`                               | required      | Goes to the openers registry, with the line found |
| `store`    | `ViewStateStore`                                        | the session's | For tests and stories                             |

## States

| State   | Looks like                                   | Story     |
| ------- | -------------------------------------------- | --------- |
| default | The field, and one line on what can be asked | `Default` |
| active  | Files and their lines, the words marked      | `Found`   |
| empty   | `Nothing says` and the words                 | `Empty`   |
| error   | Why the case couldn't be read                | `Error`   |

## Keyboard

| Key              | Does                                                          |
| ---------------- | ------------------------------------------------------------- |
| Enter            | In the field: opens the first line found, in a tab that stays |
| Down, Up         | From the field into what was found, and back                  |
| Enter, on a line | Opens the file there, as a preview                            |

## Accessibility

A group named Search. How many lines were found is a live region. Every file and line is a button.

## Tokens used

`--focus-offset`, `--focus-ring`, `--focus-width`, `--font-mono`, `--hover-bg`, `--icon-gap`, `--numeric`, `--row-height`, `--selection-bg`, `--space-0`, `--space-1`, `--space-2`, `--space-3`, `--space-6`, `--text`, `--text-faint`, `--text-md`, `--text-muted`, `--text-sm`, `--text-xs`, `--weight-semibold`.

## Do / don't

- Do: say what was not searched.
- Don't: search anything outside the open case, or send the words anywhere.
