# VisuallyHidden

**Layer:** atom · **Ticket:** BW-02-C06 · **Milestone:** M2

## Purpose

Content for screen readers only.

## Props

| Prop       | Type        | Default  | Notes                               |
| ---------- | ----------- | -------- | ----------------------------------- |
| `children` | `ReactNode` | required | Read by screen readers, never shown |

## States

| State   | Looks like                                                    | Story     |
| ------- | ------------------------------------------------------------- | --------- |
| default | Nothing: the text is clipped to 1px and taken out of the flow | `Default` |

`AllStates` shows it extending a visible label and naming an icon-only button.

## Keyboard

None. Don't put focusable content inside it.

## Accessibility

Wraps Radix VisuallyHidden, which clips the content with inline styles while keeping it in the accessibility tree. Use it to add context a sighted user gets from layout or icons. It is never `aria-hidden`.

## Tokens used

None. The hiding styles are Radix's inline styles; the module only sets `white-space: nowrap`.

## Do / don't

- Do: name icon-only controls, and add counts or context after a short visible label.
- Do: keep the wording short; it's read inline.
- Don't: hide focusable controls in it (a keyboard user would land on something invisible).
- Don't: use it to hide content from everyone; remove the content instead.
