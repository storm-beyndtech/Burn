# EvidenceTag

**Layer:** atom · **Ticket:** BW-09-C04 · **Milestone:** M9

## Purpose

Marks a claim as observed, derived or hypothesis. A word, or its first letter, so it's never colour-only.

## Props

| Prop      | Type                                      | Default  | Notes                                  |
| --------- | ----------------------------------------- | -------- | -------------------------------------- |
| `kind`    | `'observed' \| 'derived' \| 'hypothesis'` | required | The claim's tier                       |
| `compact` | `boolean`                                 | `false`  | The letter alone; the word is read out |

## States

| State   | Looks like                                                               | Story     |
| ------- | ------------------------------------------------------------------------ | --------- |
| default | The word in a box, solid, dashed or dotted as its links are in the graph | `Default` |

## Keyboard

None. EvidenceTag is not interactive.

## Accessibility

A screen reader hears the word, once, in both forms.

## Tokens used

`--icon-lg`, `--space-2`, `--border-width`, `--radius-control`, `--font-mono`, `--text-xs`, `--weight-semibold`, `--leading-ui`, `--evidence-observed`, `--evidence-derived`, `--evidence-hypothesis`, `--icon-sm`, `--space-0`.

## Do / don't

- Do: use `compact` where a list is already grouped by tier.
- Don't: tag a reported transfer as observed. It names no transaction, so it isn't evidence (ADR-031).
