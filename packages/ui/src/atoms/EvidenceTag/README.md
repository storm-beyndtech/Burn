# EvidenceTag

**Layer:** atom · **Ticket:** BW-09-C04 · **Milestone:** M9

## Purpose

Marks a claim as observed, derived or hypothesis. Colour plus a letter, so it's never colour-only.

## Props

| Prop      | Type                                      | Default  | Notes                                  |
| --------- | ----------------------------------------- | -------- | -------------------------------------- |
| `kind`    | `'observed' \| 'derived' \| 'hypothesis'` | required | The claim's tier                       |
| `compact` | `boolean`                                 | `false`  | The letter alone; the word is read out |

## States

| State   | Looks like                                                | Story     |
| ------- | --------------------------------------------------------- | --------- |
| default | O, D or H in a hairline box, then the word, in one colour | `Default` |

## Keyboard

None. EvidenceTag is not interactive.

## Accessibility

A screen reader hears the word, once. The letter is hidden from it.

## Tokens used

`--evidence-observed`, `--evidence-derived`, `--evidence-hypothesis`, `--icon-sm`, `--icon-gap`, `--border-width`, `--radius-control`, `--font-ui`, `--font-mono`, `--text-sm`, `--text-xs`, `--weight-semibold`, `--leading-ui`.

## Do / don't

- Do: use `compact` where a list is already grouped by tier.
- Don't: tag a reported transfer as observed. It names no transaction, so it isn't evidence (ADR-031).
