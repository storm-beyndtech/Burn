# Inspector

**Layer:** shell view · **Ticket:** BW-09-C24 · **Milestone:** M9

## Purpose

Properties, Claims, Receipts, Backlinks and Outline for the current selection. A normal view: it can be moved, stacked, hidden or popped out.

## Props

| Prop       | Type                | Default       | Notes                                                            |
| ---------- | ------------------- | ------------- | ---------------------------------------------------------------- |
| `index`    | `CaseIndex \| null` | required      | Null while the case loads                                        |
| `error`    | `string \| null`    | `null`        | Why the case couldn't be read, shown instead of the sections     |
| `headings` | `Heading[]`         | –             | Of the note in the tab in front. Without one there is no Outline |
| `onJump`   | `(heading) => void` | does nothing  | Called with the heading pressed                                  |
| `store`    | `SelectionStore`    | the session's | The selection every view shares                                  |

`inspect(index, id)` reads one node: what is claimed about it, the receipts behind that, what links to it, and when the chain reads place it. A claim is about a node when it cites it, names it, or is in the node's own note. An observation or a hypothesis is about it when its note links to it or names it.

On an EVM chain (ADR-046) it names the chain and calls a transaction's id its hash, and a wallet's receipts include the hash of every transfer it made or got, in time order. The part a case gives a wallet shows as **In the case**: the case's own label, not a finding. A public statement says who said it and that it wasn't read from a chain.

## States

| State   | Looks like                                           | Story       |
| ------- | ---------------------------------------------------- | ----------- |
| default | The name, then a section each for what the case says | `Default`   |
| empty   | `Nothing selected`, or `Not in this case`            | `Empty`     |
| loading | Every section, with skeleton rows                    | `Loading`   |
| error   | `The case couldn't be read`, and the error to copy   | `AllStates` |

## Keyboard

Tab moves through the section headers, the copy buttons, the claims, the receipts and the links. Enter or Space folds a section, or selects what is pressed.

## Accessibility

A group named `Inspector`, not a landmark, since a split can show two, with a level 2 heading for the selection and a level 3 heading for each section.

## Tokens used

`--text`, `--pane-pad-x`, `--space-2`. The rest come from its sections.

## Do / don't

- Do: keep reported transfers apart from the ones that name a transaction.
- Do: show a receipt the case doesn't hold as a gap.
- Don't: say verified. `burn verify` does.
