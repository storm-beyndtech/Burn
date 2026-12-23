# ProofView

**Layer:** viz · **Ticket:** BW-06-C19 · **Milestone:** M6

## Purpose

Why the case believes something, and where that is weak (09-visualization). With nothing picked it lists every hypothesis, then every claim by tier, those with gaps first. Opening one draws it as a tree, left to right: the hypothesis or claim, the evidence for it and against it, and the receipts under each.

The look is the proof sketch Storm compared for ADR-044. The replay has no counterpart: its hypotheses pane is a plain list.

**What the words mean.** They repeat what the case records (BW-06-30):

| Word                 | Means                                                                                  |
| -------------------- | -------------------------------------------------------------------------------------- |
| Backed               | The case says the reading was checked, and holds every receipt it cites                |
| Not checked          | Its receipts are in the case, which doesn't say the reading was checked                |
| Gap                  | A receipt it cites isn't in the case, or it cites none                                 |
| In / Not in the case | A transaction or receipt the claim cites itself: it is the receipt, so it has one card |

It never says a receipt was verified. That is `burn verify`'s answer, and the index doesn't hold it yet (M9).

**Colour and dash.** Evidence that holds is green for the subject and amber against it, so counter-evidence never reads as good news. A gap is red and its cards are dashed. A link's dash is its evidence's tier, as in GraphView. Every state is also in words.

**Order.** For, then against. In each, what is missing comes first, then observed, derived and hypothesis, never in one list. Gaps lead each list.

## Props

| Prop            | Type                             | Default             | Notes                                                      |
| --------------- | -------------------------------- | ------------------- | ---------------------------------------------------------- |
| `index`         | `CaseIndex \| null`              | required            | The case's index; `null` while it loads                    |
| `error`         | `string \| null`                 | `null`              | Why the case couldn't be read; shown instead of the proof  |
| `state`         | `ProofViewState`                 | the view's own      | `subject`: the open hypothesis or claim, or `null` for all |
| `onStateChange` | `(next: ProofViewState) => void` | –                   | Each subject opened, and `null` on going back              |
| `store`         | `SelectionStore`                 | the session's store | The shared selection and hover                             |
| `className`     | `string`                         | –                   | On the root                                                |

A hypothesis or claim selected in any view opens here. Selecting anything else, evidence included, leaves the open proof as it is.

## States

| State   | Looks like                                   | Story                             |
| ------- | -------------------------------------------- | --------------------------------- |
| default | The lists, or the open proof                 | `Default`, `Hypothesis` and `Gap` |
| loading | "Loading the case…", busy                    | `Loading`                         |
| empty   | "This case has no hypotheses or claims yet." | `Empty`                           |
| error   | Why the case couldn't be read                | `Error`                           |

The stories use the launch desk's hypotheses, observations and transaction notes with every transfer they cite, so a gap in a story is one the desk has.

## Keyboard

Every row and card is a button in reading order: Tab moves, Enter or Space opens or selects. Opening a proof moves the focus to "All claims"; going back returns it to the row it came from. A receipts card selects all its receipts at once, and is disabled when the case holds none.

## Accessibility

The root is a group named `Proof`. Each list is a region named by its side and tier, so what the links draw is also in the names. The links are decorative. Selected cards are pressed. The summary is announced politely when a proof opens.

## Tokens used

`--surface-0`, `--surface-1`, `--hover-bg`, `--selection-bg`, `--text`, `--text-muted`, `--text-sm`, `--text-xs`, `--font-mono`, `--numeric`, `--weight-regular`, `--border`, `--border-strong`, `--border-width`, `--success`, `--warning`, `--receipt-missing`, `--kind-claim`, `--kind-hypothesis`, `--edge-derived`, `--edge-hypothesis`, `--space-0` to `--space-6`, `--space-half`, `--control-sm`, `--control-md`, `--sidebar-min`, `--radius-control`, `--radius-popover`, `--focus-ring`, `--focus-width`, `--focus-offset`.

## Do / don't

- Do: keep `state` in the host, so the open proof survives a closed tab.
- Don't: call anything here verified until `burn verify` results are in the index.
