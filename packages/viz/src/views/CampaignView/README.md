# CampaignView

**Layer:** viz · **Ticket:** BW-06-C20 · **Milestone:** M6

## Purpose

Is it the same crew again? (09-visualization, ADR-045.) Rows are launches, in time. Columns are wallets that stand behind more than one of them. A mark says how many transfers upstream of the launch's creator the wallet is, and opens those transfers.

The look is the crew sketch of ADR-045. The replay has no counterpart.

**What it claims.** One wallet's money reached these creators, in time to pay for their launches. That is derived from observed transfers. It is never "same owner", and the view never says so.

**Reach.** Up to three transfers upstream, or fewer. `Creators` counts only wallets that launched more than once themselves, shown as 0 steps. In a dense case money reaches nearly everyone, so a wallet behind most launches says little: the view then says there are too many to single one out.

**Set aside.** A wallet that pays 25 others or more is likely a service: it is dimmed, dashed and last, with its count. "Count it" and "Set aside" overrule the rule either way. The choice lives in the view's state, not in the case.

**Transfers with no signature** (ADR-031, amendment 12) count, since they can guide an investigation, but nobody can check them. A mark that can't do without one is hollow and dashed, the transfers behind it say which, and the line on top says how many the case holds.

**What links it.** The last column says, per launch, the nearest link, or why there is none:

| Words                          | Means                                                                  |
| ------------------------------ | ---------------------------------------------------------------------- |
| 2 steps to WAL-001             | The first wallet, in column order, that stands behind it               |
| 1 step to WAL-002, set aside   | Only a wallet set aside stands behind it                               |
| nothing shared                 | Its creator was funded, by no wallet that is behind another launch     |
| creator of no other launch     | With `Creators` chosen: its creator launched nothing else in this case |
| no funding on record           | The case holds no payment to its creator, which isn't the same         |
| creator paid only after launch | The payments to its creator came too late to pay for it                |
| funding has no dates           | Its creator was paid, but the case doesn't say when                    |
| launch time not in the case    | Nothing can be shown to come before it                                 |
| creator not in the case        | The launch list names a creator the case has no address for            |

**Columns.** At most 24 wallets that count and 8 set aside are drawn. The line on top says how many there are in all.

## Props

| Prop            | Type                                | Default             | Notes                                                                                             |
| --------------- | ----------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------- |
| `index`         | `CaseIndex \| null`                 | required            | The case's index; `null` while it loads                                                           |
| `error`         | `string \| null`                    | `null`              | Why the case couldn't be read; shown instead of the launches                                      |
| `state`         | `CampaignViewState`                 | the view's own      | `steps` (0 to 3), `aside` (the analyst's word, by wallet id) and `mark` (the open one, or `null`) |
| `onStateChange` | `(next: CampaignViewState) => void` | –                   | Each change of reach, wallet set aside or counted, and mark opened or closed                      |
| `store`         | `SelectionStore`                    | the session's store | The shared selection and hover                                                                    |
| `className`     | `string`                            | –                   | On the root                                                                                       |

Opening a mark selects the wallets on its path, so every other view shows them.

## States

| State   | Looks like                               | Story                                       |
| ------- | ---------------------------------------- | ------------------------------------------- |
| default | The launches and the wallets behind them | `Default`, `Reason`, `Creators` and `Dense` |
| loading | "Loading the case…", busy                | `Loading`                                   |
| empty   | "This case has no launch list yet."      | `Empty`                                     |
| error   | Why the case couldn't be read            | `Error`                                     |

`Default` and `Reason` use the crew fixture. `Creators` and `Dense` use part of the launch desk, whose creators launch again and again and whose payments are random.

## Keyboard

The marks are one Tab stop. Left and Right move along a launch, Up and Down along a wallet's line; Enter or Space opens or closes a mark's transfers. Everything else is a button in reading order.

## Accessibility

A table: each mark's row and column headers are its launch and its wallet, and its name says both with the steps. The lines are decorative. A wallet set aside is dashed and offers "Count it", so colour isn't the only sign. The sentence on top is announced politely when it changes.

## Tokens used

`--accent`, `--accent-fg`, `--accent-hover`, `--border`, `--border-strong`, `--border-width`, `--control-md`, `--control-sm`, `--focus-offset`, `--focus-ring`, `--focus-width`, `--font-mono`, `--hover-bg`, `--numeric`, `--radius-control`, `--radius-pill`, `--selection-bg`, `--sidebar-min`, `--space-0`, `--space-1`, `--space-2`, `--space-3`, `--space-4`, `--space-8`, `--space-half`, `--surface-0`, `--surface-1`, `--text`, `--text-muted`, `--text-sm`, `--text-xs`, `--weight-regular`, `--z-sticky`.

## Do / don't

- Do: keep `state` in the host, so what the analyst set aside survives a closed tab.
- Don't: read a mark as ownership. An exchange or a shared service is the likeliest false link.
