# Inspector

**Layer:** shell view · **Ticket:** BW-09-C24, BW-09-09 · **Milestone:** M9

## Purpose

What the case says about the current selection: what it is, its money and who with, the claims about it by tier, and where it is written.

It is redone from the replay's drawer, which stays the floor to compare it with. With nothing selected it draws nothing, and the Workspace gives its room back. A part with nothing to say isn't drawn.

## Props

| Prop         | Type                    | Default       | Notes                                                                                      |
| ------------ | ----------------------- | ------------- | ------------------------------------------------------------------------------------------ |
| `index`      | `CaseIndex \| null`     | required      | Null while the case loads                                                                  |
| `error`      | `string \| null`        | `null`        | Why the case couldn't be read, shown instead of the parts                                  |
| `headings`   | `Heading[]`             | –             | Of the note in the tab in front. Without one there is no Outline                           |
| `onJump`     | `(heading) => void`     | does nothing  | Called with the heading pressed                                                            |
| `onOpenFile` | `(file, line?) => void` | –             | Opens a file of the case at a line. Without it the pane only says where things are written |
| `store`      | `SelectionStore`        | the session's | The selection every view shares                                                            |

`inspect(index, id)` reads one node. A claim is about a node when it cites it, names it, or is in the node's own note. An observation or a hypothesis is about it when its note links to it or names it. A note already told as a claim isn't listed again under "Mentioned in".

What Burn's pattern rules find in a wallet's transfers (ADR-050) comes after what the case says, always as derived: `inspect` asks the query API for it and works nothing out itself. Each names its rule and version, such as `fixed-size-transfers@1`, where a record has its own name, so nobody takes it for the case's words. It rests on every transaction it counted, one the case doesn't hold counts as missing, what was left out is said in its text, and it has no confidence. A transaction lists the findings that rest on it. Pressing one goes to the first transaction it rests on that the case holds. A finding about many can say something shorter of one: a lookalike is told which address it copies, and a deposit which payout is its own (ADR-051). What crossed a bridge has receipts on two chains.

`flowOf` adds up the money of one side. Totals are exact and of one asset: SOL when it moved, or the asset that moved most often. Transfers that two files may both record, or disagree on, are left out of the total and counted in words. Transfers with no signature are only ever counted under "Not counted" (ADR-031).

On an EVM chain (ADR-046) it names the chain beside the kind, and a wallet rests on the hash of every transfer it made or got, in time order. Amounts are in the chain's own coin when it moved. Dust is counted in words and is in no total and no list. The part a case gives a wallet shows as **The case calls it**: the case's own label, not a finding. A public statement says who said it and that it wasn't read from a chain.

## States

| State   | Looks like                                                                 | Story       |
| ------- | -------------------------------------------------------------------------- | ----------- |
| default | Name and job, money, who with, claims by tier, what it rests on, the facts | `Default`   |
| loading | Skeleton rows                                                              | `Loading`   |
| error   | `The case couldn't be read`, and the error to copy                         | `AllStates` |

## Keyboard

Tab moves through the copy and close buttons, the parties, the claims, the receipts and the links. Enter or Space folds a part, or does what a click does: a party, a claim or a receipt of the chain is selected, a pattern goes to its first transaction, and a mention, a file it rests on or "Written in" opens the file at its line. Escape clears the selection.

## Accessibility

A group named `Inspector`, not a landmark, since a split can show two, with a level 2 heading for the selection and a level 3 heading for each part. A party's job is said in words as well as by its dot.

## Tokens used

`--text`, `--space-3`, `--space-5`, `--space-8`, `--space-6`, `--motion-panel`, `--ease`, `--space-2`, `--radius-pill`, `--space-4`, `--border-width`, `--border`. The rest come from its parts.

## Do / don't

- Do: say what a total leaves out.
- Do: count a receipt the case doesn't hold as missing.
- Don't: show an empty part, or the word "none" for something the case never claimed to know.
- Don't: say verified. `burn verify` does.
