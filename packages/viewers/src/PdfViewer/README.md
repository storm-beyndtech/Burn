# PdfViewer

**Layer:** viewer · **Ticket:** BW-09-C29 · **Milestone:** M9

## Purpose

A PDF of the case in the browser's own reader, with its pages, search and zoom. No library.

## Props

| Prop        | Type             | Default  | Notes                                           |
| ----------- | ---------------- | -------- | ----------------------------------------------- |
| `src`       | `string \| null` | required | Null while there is nothing to draw             |
| `title`     | `string`         | required | The pane's title, and the document's name       |
| `loading`   | `boolean`        | `false`  | Holds the place                                 |
| `error`     | `string`         | –        | Why it couldn't be read. It shows over the rest |
| `onRetry`   | `() => void`     | –        | Leave it out when trying again can't help       |
| `supported` | `boolean`        | `true`   | Whether the browser has a reader                |

## States

| State   | Looks like                               | Story                |
| ------- | ---------------------------------------- | -------------------- |
| default | The browser's reader                     | `Default`            |
| loading | Skeleton rows                            | `Loading`            |
| error   | `The document couldn't be read`, and why | `ErrorStory` (Error) |

## Keyboard

The reader's own keys.

## Accessibility

An article named by the file, with a level 2 heading, and a frame with the same name.

## Tokens used

Those of PaneHeader.

## Do / don't

- Do: check that the bytes are a PDF first, as `PdfTab` does: a page of the web that calls itself one never opens.
- Don't: fetch anything for it. It reads the file of the case, from memory.
