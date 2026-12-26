# ImageViewer

**Layer:** viewer · **Ticket:** BW-09-C22 · **Milestone:** M9

## Purpose

Image with fit/actual size, zoom and pan. It opens whole, and never larger than its own pixels.

## Props

| Prop      | Type             | Default  | Notes                                           |
| --------- | ---------------- | -------- | ----------------------------------------------- |
| `src`     | `string \| null` | required | Null while there is nothing to draw             |
| `alt`     | `string`         | required | The pane's title and the picture's name         |
| `loading` | `boolean`        | `false`  | Holds the place                                 |
| `error`   | `string`         | –        | Why it couldn't be read. It shows over the rest |
| `onRetry` | `() => void`     | –        | Leave it out when trying again can't help       |

## States

| State   | Looks like                                                      | Story                |
| ------- | --------------------------------------------------------------- | -------------------- |
| default | The whole picture, its size in pixels, and Smaller, Larger, Fit | `Default`            |
| loading | Skeleton rows                                                   | `Loading`            |
| error   | `The picture couldn't be read`, and why                         | `ErrorStory` (Error) |

## Keyboard

Tab goes to each size button, then to a zoomed picture, which the arrow keys scroll.

## Accessibility

An article named by the file, with a level 2 heading. The picture has the file as its name.

## Tokens used

Those of PaneHeader, Toolbar and ScrollArea.

## Do / don't

- Do: open an SVG here: as a picture, nothing written in it can run.
- Don't: put an SVG of a case in the page itself.
