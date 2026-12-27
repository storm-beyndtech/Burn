# FlowSection

**Layer:** organism · **Ticket:** BW-09-C28 · **Milestone:** M9

## Purpose

The money of a wallet or a transaction: what came in and what went out as figures to compare, then with whom, the largest first.

The lists are the replay's FROM and TO (rugburn-client `case-workstation.css`, `.ws-drawer__section`, at `33d4a49`), with amounts and jobs; see `docs/intake/replay-viz-components.md`.

## Props

| Prop      | Type                                      | Default  | Notes                                                                                                  |
| --------- | ----------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------ |
| `figures` | `{ label, flow, total, detail, share }[]` | required | `share` is against the largest, null when they can't be compared; a `total` of null says `Not certain` |
| `lists`   | `{ title, parties }[]`                    | required | One a direction, in order. An empty one isn't drawn                                                    |
| `onOpen`  | `(party: FlowParty) => void`              | required | Called with the one pressed                                                                            |
| `onPoint` | `(party: FlowParty \| null) => void`      | –        | The party pointed at or focused, so other views can light it; null on leave                            |

Only which lists are collapsed, and how much of a long one is shown, lives in it.

## States

| State   | Looks like                                                                               | Story     |
| ------- | ---------------------------------------------------------------------------------------- | --------- |
| default | The figures with a bar each when two can be compared; five parties a list, then a button | `Default` |
| hover   | The hover fill behind the party                                                          | `Hover`   |
| focus   | The focus ring on the party                                                              | `Focus`   |

## Keyboard

Tab moves through each heading and party. Enter or Space folds a list or opens a party.

## Accessibility

The figures are a description list. A party's job is read out, since its dot is only a colour. The bars repeat the figures, so they are hidden from a screen reader.

## Tokens used

`--space-6`, `--text`, `--space-5`, `--space-0`, `--ember`, `--space-8`, `--job-money-in`, `--job-pays-out`, `--text-muted`, `--text-sm`, `--leading-ui`, `--space-2`, `--text-h1`, `--leading-h1`, `--space-half`, `--radius-pill`, `--border`, `--space-3`, `--radius-control`, `--hover-bg`, `--focus-width`, `--focus-ring`, `--focus-offset`, `--active-bg`, `--text-md`, `--font-mono`, `--text-faint`, `--numeric`, and the job colours of the map.

## Do / don't

- Do: say in `detail` what a total leaves out.
- Don't: add one asset to another. Give the main one, and say how many there are.
