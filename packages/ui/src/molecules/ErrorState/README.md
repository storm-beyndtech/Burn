# ErrorState

**Layer:** molecule · **Ticket:** BW-07-C10 · **Milestone:** M7

## Purpose

Icon, title, copyable error detail and a retry action.

The replay has none; it takes EmptyState's place and shape. See `docs/intake/replay-viz-components.md`.

## Props

| Prop      | Type         | Default  | Notes                                          |
| --------- | ------------ | -------- | ---------------------------------------------- |
| `title`   | `string`     | required | What went wrong, in plain words                |
| `detail`  | `string`     | –        | The error itself, with a button that copies it |
| `onRetry` | `() => void` | –        | Leave it out when trying again can't help      |

## States

| State | Looks like                                             | Story                |
| ----- | ------------------------------------------------------ | -------------------- |
| error | A `--danger` icon, the title, the detail boxed in Mono | `ErrorStory` (Error) |

## Keyboard

| Key | Does                                |
| --- | ----------------------------------- |
| Tab | Moves to Try again, then Copy error |

## Accessibility

`role="alert"`, so it is read out when it appears. The copy button's name becomes Copied, or Couldn't copy, for `--feedback-duration`.

## Tokens used

`--space-0`, `--space-2`, `--pane-pad-x`, `--pane-pad-y`, `--inspector-max`, `--border-width`, `--border`, `--surface-0`.

## Do / don't

- Do: keep the exact error in `detail`, for a report.
- Don't: put a secret, such as an endpoint's key, in `detail`.
