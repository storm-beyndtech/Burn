# WaterfallView

**Layer:** viz · **Ticket:** BW-10-C03 · **Milestone:** M10

## Purpose

One bar per agent or API call: start, duration, cost and result, with a totals row (09-visualization).

Each row is a call, in the order they started: its tool, a bar from its start to its end, and its credits. A thin line marks where one agent's run ends and the next begins. The foot adds up the calls shown, by result, with the time they took and what they cost. It is one line; in a narrow panel, as beside an open pane, it is two, with the results on the second (BW-10-10).

**The axis spans the calls on screen.** A log holds weeks and a call lasts seconds, so on one axis for the whole log every bar would be a dot. It moves with the scroll. It is the timeline's elastic clock (BW-06-26): a long wait folds into a shaded band, named when there is room. The timeline's own lane shows the whole log.

**Colour and shape.** Done is solid green, from the cache is hollow green, failed is solid red, timed out is hollow red, and refused is grey. The word stands beside every bar that isn't done.

**Cost.** A call with no known price is counted as one and never as free. When only some have a price, the foot says how many don't.

## Props

| Prop        | Type                          | Default             | Notes                                                             |
| ----------- | ----------------------------- | ------------------- | ----------------------------------------------------------------- |
| `runs`      | `readonly AgentRun[] \| null` | required            | The lines of `agent-runs.jsonl` (ADR-021); `null` while they load |
| `error`     | `string \| null`              | `null`              | Why the case couldn't be read; shown instead of the calls         |
| `store`     | `SelectionStore`              | the session's store | The shared selection and time window                              |
| `className` | `string`                      | –                   | On the root                                                       |

A call's id in the shared selection is `run:<id>`, as in the timeline. One picked in another view comes into view here. The shared time window keeps the calls that ran in it, even in part.

## States

| State   | Looks like                                                                 | Story                |
| ------- | -------------------------------------------------------------------------- | -------------------- |
| default | The axis, the calls and the totals                                         | `Default`, `Whole`   |
| loading | "Loading the case…", busy                                                  | `Loading`            |
| empty   | "No agent has worked on this case yet.", or none in the shared time window | `Empty`, `AllStates` |
| error   | Why the case couldn't be read                                              | `ErrorStory` (Error) |

## Keyboard

The calls are one Tab stop. The up and down arrows move between them, Page Up and Page Down by a screen, Home and End to the ends. Enter or Space selects; with Shift it adds, with Ctrl or Cmd it toggles.

## Accessibility

The root is a group named `Agent calls`. Each row is a button named by its own text, with its result and start said as well, with its place in the whole list: only the rows on screen are drawn. The one with the focus stays drawn when it is scrolled away. The axis is decorative.

## Tokens used

`--surface-0`, `--surface-1`, `--hover-bg`, `--selection-bg`, `--text`, `--text-muted`, `--text-faint`, `--text-sm`, `--text-xs`, `--font-mono`, `--numeric`, `--success`, `--danger`, `--border`, `--border-width`, `--space-0` to `--space-4`, `--space-half`, `--control-md`, `--focus-ring`, `--focus-width`, `--focus-offset`.

## Do / don't

- Do: give it every call, and let the shared time window narrow them.
- Don't: show a price as zero when it isn't known.
