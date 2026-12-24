# Address

**Layer:** molecule · **Ticket:** BW-09-C01 · **Milestone:** M9

## Purpose

An on-chain address or signature: Mono plus MiddleTruncate. Display only.

## Props

| Prop    | Type                                       | Default  | Notes                                               |
| ------- | ------------------------------------------ | -------- | --------------------------------------------------- |
| `value` | `string`                                   | required | The whole address or signature; empty shows as none |
| `kind`  | `'wallet' \| 'token' \| 'program' \| 'tx'` | none     | Said in the tooltip; a `tx` is called a signature   |
| `head`  | `number`                                   | `4`      | Characters kept before the ellipsis                 |
| `tail`  | `number`                                   | `4`      | Characters kept after it                            |

## States

| State   | Looks like                                               | Story     |
| ------- | -------------------------------------------------------- | --------- |
| default | Both ends in Mono, with an ellipsis between              | `Default` |
| hover   | The whole value in a tooltip, after its kind             | `Hover`   |
| empty   | "no address", or "no signature" for a `tx`, in the faint | `Empty`   |

## Keyboard

None. Address is not interactive. EntityChip is the one to press.

## Accessibility

The hidden middle stays in the page, so a screen reader reads the whole value and a copy holds all of it. The tooltip adds nothing that isn't in the page.

## Tokens used

None of its own. Mono gives the type and the colours.

## Do / don't

- Do: use it wherever an address or a signature is shown (08-guardrails).
- Don't: leave out an address that is missing. Pass the empty value, so the gap shows.
