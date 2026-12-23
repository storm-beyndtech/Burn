# Scrubber

**Layer:** viz · **Ticket:** BW-06-C15 · **Milestone:** M6

## Purpose

The time cursor, with play, pause and step for replay. Its owner binds it to the shared time window (the selection store's `timeWindow`).

It ports the replay's dock clock (rugburn-client `case-workstation.css` and `.tsx`, `.ws-dock`, `.ws-readout`, `.ws-clock`, at `33d4a49`); see `docs/intake/replay-viz-components.md`.

## Props

| Prop       | Type                                 | Default  | Notes                                                                     |
| ---------- | ------------------------------------ | -------- | ------------------------------------------------------------------------- |
| `domain`   | `[t0, t1]` (ms)                      | required | The case's first and last moment                                          |
| `value`    | `number` (ms)                        | required | The cursor; held inside the domain                                        |
| `playing`  | `boolean`                            | required | Shows Pause while playing                                                 |
| `clock`    | `CaseClock`                          | –        | The elastic clock (BW-06-26); without it the rail is linear               |
| `onChange` | `(next: { value, playing }) => void` | required | After a scrub, key, play, pause or step; scrubbing and stepping stop play |
| `disabled` | `boolean`                            | `false`  | For the `disabled` state: nothing to replay                               |

## States

| State    | Looks like                                              | Story      |
| -------- | ------------------------------------------------------- | ---------- |
| default  | Play, Step, the Mono clock readout, rail and ember head | `Default`  |
| hover    | The rail brightens                                      | `Hover`    |
| focus    | The focus ring around the clock                         | `Focus`    |
| active   | While scrubbing, the head's dot grows                   | `Active`   |
| disabled | Faint head, faded buttons, no scrubbing                 | `Disabled` |

With a `clock`, waits that are long for the case are folded and hatched, as the replay's are, and each names its length on hover.

## Keyboard

Tab to Play, Step and the clock. On the clock: Left and Right (or Down and Up) move a hundredth of the clock, Shift moves ten; Page Up and Page Down move ten; Home and End go to the ends.

## Accessibility

The clock is a `slider` named `Case clock`, its value in milliseconds and its text the full UTC time. Play and Step are IconButtons named for what they do.

## Tokens used

`--border-strong`, `--border-width`, `--ember`, `--text-muted`, `--text-faint`, `--radius-pill`, `--space-0`, `--space-1`, `--space-2`, `--space-half`, `--control-md`, `--focus-width`, `--focus-ring`, `--focus-offset`, `--motion-panel`, `--ease`.

## Do / don't

- Do: drive `value` from the time window, so every view moves with the clock.
- Don't: keep play running after a scrub; the analyst has taken the wheel.
