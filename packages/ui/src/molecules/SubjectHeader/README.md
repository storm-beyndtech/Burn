# SubjectHeader

**Layer:** molecule · **Ticket:** BW-09-C27 · **Milestone:** M9

## Purpose

What a pane is about: its kind, one large name, a line of marks and a line of why, with copy, open the file and close.

It is the head of the replay's drawer (rugburn-client `case-workstation.css`, `.ws-drawer`, at `33d4a49`) with a larger name and more room; see `docs/intake/replay-viz-components.md`.

## Props

| Prop         | Type         | Default  | Notes                                               |
| ------------ | ------------ | -------- | --------------------------------------------------- |
| `kind`       | `string`     | required | What sort of thing it is: `Wallet`                  |
| `title`      | `ReactNode`  | required | Its name, whole                                     |
| `words`      | `boolean`    | `false`  | The title is a sentence, set to be read             |
| `mono`       | `boolean`    | `false`  | The title is an address, a signature or a tool      |
| `marks`      | `ReactNode`  | –        | One line under the name: a job, a tier, a result    |
| `note`       | `ReactNode`  | –        | Why, in the muted tone                              |
| `copyValue`  | `string`     | –        | Adds a copy button, which copies this               |
| `onOpenFile` | `() => void` | –        | Adds a button that opens the file it is written in  |
| `onClose`    | `() => void` | –        | Adds a close button. The pane handles Escape itself |

## States

| State   | Looks like                                | Story     |
| ------- | ----------------------------------------- | --------- |
| default | Only the lines it has something to say on | `Default` |

## Keyboard

Tab moves to the copy button, the button that opens the file, then the close button.

## Accessibility

The title is a level 2 heading. The close button's tooltip shows Esc.

## Tokens used

`--space-2`, `--control-md`, `--text-muted`, `--font-mono`, `--text-xs`, `--weight-semibold`, `--weight-regular`, `--space-half`, `--space-0`, `--text`, `--font-ui`, `--text-h1`, `--leading-h1`, `--text-h2`, `--leading-ui`, `--space-3`, `--text-md`.

## Do / don't

- Do: give it one per pane.
- Don't: put a second figure or a table in `marks`.
