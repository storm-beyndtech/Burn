# MarkdownViewer

**Layer:** viewer · **Ticket:** BW-09-C19 · **Milestone:** M9

## Purpose

A note as a page to read (ADR-048): its Markdown drawn, its links live, claims with their tier, and the text of the file one button away. Text files take the same page.

## Props

| Prop      | Type                         | Default  | Notes                                                               |
| --------- | ---------------------------- | -------- | ------------------------------------------------------------------- |
| `path`    | `string`                     | required | The pane's title, and where the note's own links start from         |
| `source`  | `string`                     | required | The note as it is in the file                                       |
| `plain`   | `boolean`                    | `false`  | A text file: nothing is hidden, and only what it names is a link    |
| `links`   | `CaseLinks`                  | –        | What names point at. Without it no name is called missing           |
| `onOpen`  | `(item: ViewerItem) => void` | required | Called with a file, or a node of the graph to pick                  |
| `place`   | `{ line?: number }`          | –        | The line to bring into view and mark. A new object goes there again |
| `loading` | `boolean`                    | `false`  | Holds the place                                                     |
| `error`   | `string`                     | –        | The error itself                                                    |
| `onRetry` | `() => void`                 | –        | Leave it out when trying again can't help                           |

`NoteTab` is the viewer in a tab, as the registry has it. `dress.ts` turns the note into decorations, and `blocks.ts` draws what isn't a line: a table, the properties, a bullet. The look is `proseSkin` in `@burn/themes`.

## States

| State        | Looks like                                                    | Story                |
| ------------ | ------------------------------------------------------------- | -------------------- |
| default      | A column of words in the middle of the pane, properties first | `Default`            |
| claims       | A dashed or dotted edge by tier, and the tier in words        | `Claims`             |
| at a line    | The line, table row or property on the selection fill         | `AllStates`          |
| own text     | The file with its marks and line numbers, as CodeViewer       | `AllStates`          |
| no such name | Dashed under, and not a link                                  | `Default`            |
| empty        | `This file is empty`                                          | `Empty`              |
| error        | `The file couldn't be read`, the error to copy, and a retry   | `ErrorStory` (Error) |
| loading      | Skeleton rows                                                 | `Loading`            |

## Keyboard

Tab reaches the button for the file's own text, then the page, then each link in it. Enter follows a link. The arrows scroll the page.

## Accessibility

An article named by the file, holding a document with the same name. Headings are headings with their level, a table is a table, and a checkbox says `Done` or `To do`. A claim says its tier, its confidence and a missing receipt in words.

## Tokens used

`--text` here; the page's are listed in `proseSkin`.

## Do / don't

- Do: keep every character in the document. What is hidden is still there to copy and to search.
- Don't: make HTML from a note, or fetch what it points at.
