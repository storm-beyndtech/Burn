# BacklinksSection

**Layer:** organism · **Ticket:** BW-09-C15 · **Milestone:** M9

## Purpose

Inspector section: notes and entities linking to the selection. None, nothing drawn.

## Props

| Prop      | Type                               | Default     | Notes                                                                                               |
| --------- | ---------------------------------- | ----------- | --------------------------------------------------------------------------------------------------- |
| `links`   | `{ from, context, at?, title? }[]` | required    | In reading order; `context` is the words around the link, or empty; `at` ends the row, as `line 21` |
| `onOpen`  | `(link: Backlink) => void`         | required    | Called with the one pressed                                                                         |
| `loading` | `boolean`                          | `false`     | Holds the place; the header claims no count                                                         |
| `title`   | `string`                           | `Backlinks` | The section's heading                                                                               |

Only whether the section is collapsed, and how many are listed, lives in it.

## States

| State   | Looks like                                                                                                                  | Story     |
| ------- | --------------------------------------------------------------------------------------------------------------------------- | --------- |
| default | A row a link, with the words around it on a second line, or where it is at the end of the row. Five, then a button for more | `Default` |
| loading | Three skeleton rows                                                                                                         | `Loading` |

## Keyboard

Tab moves through the header and each row. Enter or Space on the header collapses or opens the section, and on a row opens its note.

## Accessibility

A heading that is a disclosure (SectionHeader) over a list of buttons. A line cut to fit keeps all of its words in its name and its title.

## Tokens used

`--space-2`, `--text`, `--space-0`, `--space-3`.

## Do / don't

- Do: keep a note that links twice there twice, each with its own words.
- Don't: call a mention that isn't a link a backlink.
