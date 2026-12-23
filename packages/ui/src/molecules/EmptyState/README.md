# EmptyState

**Layer:** molecule · **Ticket:** BW-07-C09 · **Milestone:** M7

## Purpose

Icon, one-line title, body and an optional action. Used by every pane.

Ported from the replay's `.ws-pane__empty` and `.ws-pane__action`: muted words at the top of the pane, not a picture in its middle. See `docs/intake/replay-viz-components.md`.

## Props

| Prop     | Type                 | Default  | Notes                    |
| -------- | -------------------- | -------- | ------------------------ |
| `icon`   | `IconName`           | required | Drawn faint              |
| `title`  | `string`             | required | What isn't here          |
| `body`   | `ReactNode`          | –        | Why, or how it fills     |
| `action` | `{ label, onClick }` | –        | A small secondary Button |

## States

| State | Looks like                             | Story   |
| ----- | -------------------------------------- | ------- |
| empty | The words in line with the pane's rows | `Empty` |

## Keyboard

| Key | Does                                 |
| --- | ------------------------------------ |
| Tab | Moves to the action, if there is one |

## Accessibility

The icon is hidden; the words are plain paragraphs. It announces nothing, since an empty pane is no event.

## Tokens used

`--space-0`, `--space-1`, `--space-2`, `--pane-pad-x`, `--pane-pad-y`, `--sidebar-max`.

## Do / don't

- Do: say what would fill the pane.
- Don't: use it for a failure; that is ErrorState.
