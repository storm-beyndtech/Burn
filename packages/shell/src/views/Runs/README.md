# Runs

**Layer:** shell view · **Ticket:** BW-10-C04 · **Milestone:** M10

## Purpose

Agent runs grouped by tool and result, with totals.

The dearest tool comes first. Under each is a row per result with how many calls ended so; opening one lists its calls, fifty at a time. A call that failed, timed out or was refused says why. Picking a call selects it, so the waterfall shows its bar.

## Props

| Prop        | Type                          | Default             | Notes                                                             |
| ----------- | ----------------------------- | ------------------- | ----------------------------------------------------------------- |
| `runs`      | `readonly AgentRun[] \| null` | required            | The lines of `agent-runs.jsonl` (ADR-021); `null` while they load |
| `error`     | `string \| null`              | `null`              | Why the case couldn't be read; shown instead of the list          |
| `store`     | `SelectionStore`              | the session's store | The shared selection and time window                              |
| `className` | `string`                      | –                   | On the root                                                       |

A call picked in another view opens its group here. The shared time window keeps the calls that ran in it, and the totals follow.

## States

| State   | Looks like                                           | Story                |
| ------- | ---------------------------------------------------- | -------------------- |
| default | What it all comes to, then each tool and its results | `Default`            |
| loading | Skeleton rows                                        | `Loading`            |
| empty   | `No agent runs`, or none in the shared time window   | `Empty`              |
| error   | The error to copy                                    | `ErrorStory` (Error) |

## Keyboard

Tab moves through the tools, their results and the calls listed. Enter or Space opens a tool or a result, or selects a call.

## Accessibility

A group named `Runs`. Each tool is a named group with a level 3 heading. Tools and results say whether they are open, and the selected call is the current one.

## Tokens used

`--text`, `--space-6`, `--space-5`, `--space-0`, `--space-3`, `--text-muted`, `--text-sm`, `--leading-ui`, `--text-h1`, `--weight-semibold`, `--leading-h1`, `--space-2`.

## Do / don't

- Do: give it the same calls as the waterfall.
- Don't: list a call without saying why it failed.
