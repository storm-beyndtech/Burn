# Entities

**Layer:** view · **Ticket:** BW-09-C25 · **Milestone:** M9

## Purpose

What the case has on the chain, to pick from: wallets, tokens, programs and transactions, one kind at a time. The kinds are headings with their count, one under another; the open one has its list under it.

What the case has a name for comes first, then what has the most links; transactions go by time, the newest first. A wallet says its job on the map. The field finds by name, by address and by job, so `collects` is every wallet that collects. Names the notes use and the case has nothing for are a kind of their own, Missing, each with where it is written.

There is no filter by tier: nearly everything on the chain is observed, so it would keep all or nothing.

## Props

| Prop         | Type                   | Default       | Notes                                                    |
| ------------ | ---------------------- | ------------- | -------------------------------------------------------- |
| `index`      | `CaseIndex \| null`    | required      | Null while the case loads                                |
| `error`      | `string \| null`       | `null`        | Why the case couldn't be read                            |
| `stateKey`   | `string`               | required      | What was typed, the kind and the place are kept under it |
| `onOpenFile` | `(file, line) => void` | required      | Goes to where a missing name is written                  |
| `store`      | `SelectionStore`       | the session's | The selection every view shares                          |
| `memory`     | `ViewStateStore`       | the session's | For tests and stories                                    |

## States

| State   | Looks like                                                               | Story     |
| ------- | ------------------------------------------------------------------------ | --------- |
| default | The field, a heading for each kind the case has, and the open one's list | `Default` |
| active  | Only what has every word typed; the counts follow                        | `Active`  |
| missing | Each name with the files and lines that use it                           | `Missing` |
| loading | Skeleton rows                                                            | `Loading` |
| empty   | `No wallets, tokens or transactions in this case.`                       | `Empty`   |
| error   | Why the case couldn't be read                                            | `Error`   |

A kind the case has none of isn't drawn. Words that only another kind has open that kind.

## Keyboard

| Key                          | Does                                                 |
| ---------------------------- | ---------------------------------------------------- |
| Down, in the field           | Goes into the list                                   |
| Up, Down, Page Up, Page Down | Move in the list; Up from its first row is the field |
| Home, End                    | The first, the last                                  |
| Enter, Space                 | Picks it, for every view                             |

## Accessibility

A group named Entities. Each kind is a button that says whether it is open and how many it holds; the list is a listbox named by its kind, and names the row the keys are on. Only the rows in view are drawn, each with its place and the size of the whole.

## Tokens used

`--focus-offset`, `--focus-ring`, `--focus-width`, `--font-ui`, `--hover-bg`, `--leading-ui`, `--numeric`, `--row-height`, `--selection-bg`, `--space-0`, `--space-2`, `--space-3`, `--space-6`, `--text`, `--text-faint`, `--text-md`, `--text-muted`, `--text-sm`, `--text-xs`.

## Do / don't

- Do: pick through the shared selection, so the map, the graph and the pane follow.
- Don't: show a time the case doesn't give, or a job no rule gave.
