# Timestamp

**Layer:** atom · **Ticket:** BW-06-C04 · **Milestone:** M6

## Purpose

A time value in absolute, relative or clock form, with the zone label shown.

The clock form is the replay's case-clock read-out (rugburn-client `case-workstation.tsx`, `clockTime` and `.ws-readout`, at `33d4a49`); see `docs/intake/replay-viz-components.md`.

## Props

| Prop     | Type                        | Default  | Notes                                                           |
| -------- | --------------------------- | -------- | --------------------------------------------------------------- |
| `value`  | `string \| number`          | required | ISO time or milliseconds; empty or unreadable shows `undated`   |
| `format` | `'abs' \| 'rel' \| 'clock'` | `'abs'`  | `2026-08-24 21:43:42`, `3h ago`, `08-24 21:43:42`               |
| `tz`     | `'WAT' \| 'UTC'`            | `'UTC'`  | WAT is UTC+1 with no daylight saving; the label is always shown |

## States

| State   | Looks like                                 | Story     |
| ------- | ------------------------------------------ | --------- |
| default | Mono, tabular time with a faint zone label | `Default` |
| empty   | Faint `undated`                            | `Empty`   |

## Keyboard

None.

## Accessibility

A `time` element with a machine-readable `datetime` and a `title` giving the UTC time, so a WAT or relative time can always be checked. An undated value says `undated` in words; it is never left blank or guessed (09-visualization).

## Tokens used

`--text`, `--text-faint`, `--font-mono`, `--text-sm`, `--numeric`, `--leading-ui`.

## Do / don't

- Do: show chain times in UTC unless the analyst picked WAT.
- Don't: drop the zone label to save space.
