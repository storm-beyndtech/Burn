# OutlineSection

**Layer:** organism · **Ticket:** BW-09-C16 · **Milestone:** M9

## Purpose

Inspector section: headings of the active Markdown tab.

## Props

| Prop       | Type                         | Default  | Notes                                           |
| ---------- | ---------------------------- | -------- | ----------------------------------------------- |
| `headings` | `{ depth, text, id }[]`      | required | In the file's order; `id` is unique in the file |
| `onJump`   | `(heading: Heading) => void` | required | Called with the one pressed                     |

Only whether the section is collapsed lives in it.

## States

| State   | Looks like                                                  | Story     |
| ------- | ----------------------------------------------------------- | --------- |
| default | A row a heading, a step in for each level under the top one | `Default` |
| empty   | `No headings`                                               | `Empty`   |

## Keyboard

Tab moves through the header and each heading. Enter or Space on the header collapses or opens the section, and on a heading jumps to it.

## Accessibility

A heading that is a disclosure (SectionHeader) over a list of buttons. The levels are shown by the indent only.

## Tokens used

`--space-0`, `--space-1`, `--space-3`, `--text`.

## Do / don't

- Do: give two headings with the same words different ids.
- Don't: show it for a file that has no headings by nature. Leave the section out.
