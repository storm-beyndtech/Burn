# PropertiesSection

**Layer:** organism · **Ticket:** BW-09-C14 · **Milestone:** M9

## Purpose

Inspector section: the selected item's properties. None, nothing drawn.

## Props

| Prop      | Type                             | Default  | Notes                                                                |
| --------- | -------------------------------- | -------- | -------------------------------------------------------------------- |
| `title`   | `string`                         | –        | The section's heading. Without one the facts stand alone             |
| `rows`    | `{ label, value, copyValue? }[]` | required | A `value` of nothing shows as "none"; `copyValue` adds a copy button |
| `loading` | `boolean`                        | `false`  | Holds the place                                                      |

Labels are unique in one section. Only whether it is collapsed lives in it.

## States

| State   | Looks like                 | Story     |
| ------- | -------------------------- | --------- |
| default | A label and a value a line | `Default` |
| loading | Three skeleton rows        | `Loading` |

## Keyboard

Tab moves through the header and each copy button. Enter or Space on the header collapses or opens the section.

## Accessibility

A heading that is a disclosure (SectionHeader) over a description list. It is not a landmark, since several inspectors can be open at once.

## Tokens used

`--space-2`, `--text`, `--space-0`.

## Do / don't

- Do: pass a property the case leaves open, with no value. The gap is worth seeing.
- Don't: put a claim here. A property is what the case records; a claim has a tier and receipts (ClaimsSection).
