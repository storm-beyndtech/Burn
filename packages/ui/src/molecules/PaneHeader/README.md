# PaneHeader

**Layer:** molecule · **Ticket:** BW-09-C06 · **Milestone:** M9

## Purpose

The header inside a dock pane: title and a toolbar slot.

## Props

| Prop       | Type        | Default  | Notes                                   |
| ---------- | ----------- | -------- | --------------------------------------- |
| `title`    | `string`    | required | The pane's heading                      |
| `subtitle` | `ReactNode` | none     | A path, a count or a state, on one line |
| `toolbar`  | `ReactNode` | none     | A Toolbar, at the end of the row        |

## States

| State   | Looks like                                                                 | Story     |
| ------- | -------------------------------------------------------------------------- | --------- |
| default | The title, the muted subtitle, and the toolbar at the end, over a hairline | `Default` |

## Keyboard

None of its own. The toolbar has its keys.

## Accessibility

A `header` with a level 2 heading, over the level 3 headings of SectionHeader.

## Tokens used

`--space-0`, `--space-1`, `--space-2`, `--pane-pad-x`, `--control-md`, `--border-width`, `--border`.

## Do / don't

- Do: put what the pane shows in the title, and where it comes from in the subtitle.
- Don't: use it where the tab already says the same and there is no toolbar.
