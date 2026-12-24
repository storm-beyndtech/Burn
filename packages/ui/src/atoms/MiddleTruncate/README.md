# MiddleTruncate

**Layer:** atom · **Ticket:** BW-08-C01 · **Milestone:** M8

## Purpose

Middle ellipsis (`GeUn…a1F3`), with the full value kept for copy and the tooltip.

## Props

| Prop    | Type     | Default  | Notes                               |
| ------- | -------- | -------- | ----------------------------------- |
| `value` | `string` | required | The whole value                     |
| `head`  | `number` | `4`      | Characters kept before the ellipsis |
| `tail`  | `number` | `4`      | Characters kept after it            |

A ref and other HTML attributes pass through to the `span`, so a Tooltip can wrap it.

## States

| State   | Looks like                                                                   | Story     |
| ------- | ---------------------------------------------------------------------------- | --------- |
| default | Both ends with an ellipsis between; whole when shortening would save nothing | `Default` |

## Keyboard

None. MiddleTruncate is not interactive.

## Accessibility

The hidden middle stays in the page, so a screen reader reads the whole value and a copy holds all of it. The ellipsis is drawn by the stylesheet with empty alternative text, so it is neither read nor copied.

## Tokens used

None. It takes the type and colour of what holds it.

## Do / don't

- Do: put it inside Mono for an address, a signature or an ID (08-guardrails).
- Do: wrap it, or the control that holds it, in a Tooltip with the full value.
- Don't: use it for labels; those take an end ellipsis.
