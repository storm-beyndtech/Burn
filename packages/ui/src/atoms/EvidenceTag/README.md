# EvidenceTag

**Layer:** atom · **Ticket:** BW-09-C04 · **Milestone:** M9

## Purpose

Marks a claim as observed, derived or hypothesis. A mark that is full, half full or empty, and its word, so it's never colour-only.

## Props

| Prop      | Type                                      | Default  | Notes                                |
| --------- | ----------------------------------------- | -------- | ------------------------------------ |
| `kind`    | `'observed' \| 'derived' \| 'hypothesis'` | required | The claim's tier                     |
| `compact` | `boolean`                                 | `false`  | The mark alone; the word is read out |

## States

| State   | Looks like                                                            | Story     |
| ------- | --------------------------------------------------------------------- | --------- |
| default | A diamond, full, half full or empty, and the word in the tier's light | `Default` |

## Keyboard

None. EvidenceTag is not interactive.

## Accessibility

A screen reader hears the word, once, in both forms.

## Tokens used

`--space-2`, `--border-width`, `--text-sm`, `--weight-semibold`, `--leading-ui`, `--evidence-observed`, `--evidence-derived`, `--evidence-hypothesis`.

## Do / don't

- Do: use `compact` where a list is already grouped by tier.
- Don't: tag a reported transfer as observed. It names no transaction, so it isn't evidence (ADR-031).
