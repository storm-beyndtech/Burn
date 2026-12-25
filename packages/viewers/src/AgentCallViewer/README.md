# AgentCallViewer

**Layer:** viewer · **Ticket:** BW-10-C02 · **Milestone:** M10

## Purpose

One agent or API call: request, response, timing, cost and result.

## Props

| Prop      | Type               | Default  | Notes                                                             |
| --------- | ------------------ | -------- | ----------------------------------------------------------------- |
| `call`    | `AgentRun \| null` | required | One line of `agent-runs.jsonl` (ADR-021); null when there is none |
| `loading` | `boolean`          | `false`  | Holds the place                                                   |
| `error`   | `string`           | –        | The error itself. It shows over `loading` and the call            |
| `onRetry` | `() => void`       | –        | Leave it out when trying again can't help                         |
| `onClose` | `() => void`       | –        | Adds a close button; Escape does the same                         |

The request and the response are opened out over lines when they are JSON. Only the space between their parts changes: a number past 2^53 keeps every digit.

## States

| State   | Looks like                                                                 | Story                |
| ------- | -------------------------------------------------------------------------- | -------------------- |
| default | The tool, how it ended and why, how long it took, its cost, and both texts | `Default`            |
| empty   | `No call`                                                                  | `AllStates`          |
| error   | `The call couldn't be read`, the error to copy, and a retry                | `ErrorStory` (Error) |
| loading | Skeleton rows                                                              | `Loading`            |

## Keyboard

Tab moves through the scrolling body, each copy button, the two headings, and each text. Escape closes it when it can be closed.

## Accessibility

An article named `Agent call`, with a level 2 heading over it and over each text. The facts are a description list. An error is announced.

## Tokens used

`--text`, `--space-6`, `--space-3`, `--space-8`, `--space-5`, `--space-0`.

## Do / don't

- Do: leave out what isn't known. A price of none isn't a price of zero.
- Don't: render an answer as anything but text. It can hold names and memos anyone could write on chain.
