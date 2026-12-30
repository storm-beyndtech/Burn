# CampaignView

**Layer:** viz · **Ticket:** BW-06-C20 · **Milestone:** M6

## Purpose

Is it the same crew again? (09-visualization, ADR-045.) One row for each wallet that stands behind more than one launch, with a mark for each launch, first to last. Under the rows are the launches of the open wallet, and the transfers that put it behind the one picked.

**What it claims.** One wallet's money reached these creators, in time to pay for their launches, or the wallet launched them itself. That is derived from observed transfers and launch lists. It is never "same owner", and the view never says so.

**The marks.** The nearer the wallet is to the creator, the taller its mark: tallest where it is the creator, shortest at three transfers upstream. A dot is a launch it isn't behind. The launches are in order and not to scale. Those with no time come last, and the heading says how many there are.

**Reach.** Up to three transfers upstream, or fewer. `Creators` counts only wallets that launched more than once themselves. In a dense case money reaches nearly everyone, so a wallet behind most launches says little: the line under the rows then says there are too many to single one out.

**Set aside.** A wallet that pays 25 others or more is likely a service: it is dimmed and under the rest, with its count. "Count it" and "Set aside" overrule the rule either way, on the row the pointer or the keyboard is on. The choice lives in the view's state, not in the case.

**Transfers with no signature** (ADR-031, amendment 12) count, since they can guide an investigation, but nobody can check them. A mark that can't do without one is broken in the middle, the transfers behind it say which, and a line under the rows says how many the case holds.

**Nothing shared.** The last row counts the launches no wallet is behind, by reason, and opens like any other:

| Words                                  | Means                                                                  |
| -------------------------------------- | ---------------------------------------------------------------------- |
| whose funding leads to no other launch | Its creator was funded, by no wallet that is behind another launch     |
| whose creator has no other launch      | With `Creators` chosen: its creator launched nothing else in this case |
| with no funding on record              | The case holds no payment to its creator, which isn't the same         |
| paid only after launch                 | The payments to its creator came too late to pay for it                |
| with undated funding                   | Its creator was paid, but the case doesn't say when                    |
| with no launch time                    | Nothing can be shown to come before it                                 |
| with no creator address                | The launch list names a creator the case has no address for            |

**Limits.** The first 6 wallets that count and 2 set aside are drawn, and a button draws the rest, up to 24 and 8. A line under the rows says how many are left out even then, and is there only when some are. A wallet's first 50 launches are listed, and a button lists the rest. Past 160 launches the dots are left out.

## Props

| Prop            | Type                                | Default             | Notes                                                                                                                                                                                   |
| --------------- | ----------------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index`         | `CaseIndex \| null`                 | required            | The case's index; `null` while it loads                                                                                                                                                 |
| `error`         | `string \| null`                    | `null`              | Why the case couldn't be read; shown instead of the launches                                                                                                                            |
| `state`         | `CampaignViewState`                 | the view's own      | `steps` (0 to 3), `aside` (the analyst's word, by wallet id), `mark` (the open wallet and launch, or `null` for the first) and `split` (the lower half's share once dragged, or `null`) |
| `onStateChange` | `(next: CampaignViewState) => void` | –                   | Each change of reach, wallet set aside or counted, and wallet or launch opened                                                                                                          |
| `store`         | `SelectionStore`                    | the session's store | The shared selection and hover                                                                                                                                                          |
| `className`     | `string`                            | –                   | On the root                                                                                                                                                                             |

The first wallet is open until another is picked, so the lower half is never empty. The line between the halves can be dragged, and a double-click gives back the height its rows ask for. Picking a wallet selects it. Picking a launch, in the list or by its mark, selects the wallets on its path, so every other view shows them.

## States

| State   | Looks like                                    | Story                                                  |
| ------- | --------------------------------------------- | ------------------------------------------------------ |
| default | The wallets, and the launches they are behind | `Default`, `Reason`, `Nothing`, `Creators` and `Dense` |
| loading | "Loading the case…", busy                     | `Loading`                                              |
| empty   | "This case has no launch list yet."           | `Empty`                                                |
| error   | Why the case couldn't be read                 | `Error`                                                |

`Default`, `Reason` and `Nothing` use the crew fixture. `Creators` and `Dense` use part of the launch desk, whose creators launch again and again and whose payments are random.

## Keyboard

The wallets are one Tab stop, and so are the open one's launches. Up and Down move between them; Enter or Space opens one. On the line between the halves, Up and Down move it. Everything else is a button in reading order.

## Accessibility

The wallets are a table. The strip of marks is a picture for the pointer: it is hidden from screen readers, which get the same launches from the list under it. A wallet set aside says so in words and offers "Count it", so colour isn't the only sign. The sentence on top is announced politely when it changes.

## Tokens used

`--border`, `--border-strong`, `--border-width`, `--control-md`, `--control-sm`, `--focus-offset`, `--focus-ring`, `--focus-width`, `--font-mono`, `--hover-bg`, `--kind-tx`, `--map-edge-active`, `--map-node`, `--numeric`, `--radius-control`, `--radius-pill`, `--sash-active`, `--selection-bg`, `--sidebar-max`, `--sidebar-min`, `--space-0`, `--space-1`, `--space-2`, `--space-3`, `--space-4`, `--space-5`, `--space-6`, `--space-8`, `--surface-0`, `--text`, `--text-lg`, `--text-muted`, `--text-sm`, `--text-xs`, `--weight-regular`, `--weight-semibold`, `--z-sticky`.

## Do / don't

- Do: keep `state` in the host, so what the analyst set aside survives a closed tab.
- Don't: read a mark as ownership. An exchange or a shared service is the likeliest false link.
