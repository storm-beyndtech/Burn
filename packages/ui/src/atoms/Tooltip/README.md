# Tooltip

**Layer:** atom · **Ticket:** BW-03-C02 · **Milestone:** M3

## Purpose

A Radix tooltip: `--tooltip-delay` (500ms) first delay, then instant for `--tooltip-skip` (800ms) while moving between triggers.

## Props

| Prop       | Type                                     | Default  | Notes                                                        |
| ---------- | ---------------------------------------- | -------- | ------------------------------------------------------------ |
| `content`  | `ReactNode`                              | required | A few words; never the only place information lives          |
| `side`     | `'top' \| 'right' \| 'bottom' \| 'left'` | `'top'`  | Flips when there is no room                                  |
| `kbd`      | `string[]`                               | none     | Keys that do the same thing, shown in Mono after the content |
| `children` | `ReactElement`                           | required | One focusable element, the trigger                           |

`TooltipProvider` shares the delays across a region (a bar, a toolbar). A Tooltip outside one brings its own, so it still works but cannot skip the delay after a neighbour.

## States

| State   | Looks like                                     | Story     |
| ------- | ---------------------------------------------- | --------- |
| default | Closed: only the trigger                       | `Default` |
| focus   | Open: `--surface-3`, popover radius and shadow | `Focus`   |

`AllStates` shows each side and a tooltip without keys.

## Keyboard

| Key    | Does                        |
| ------ | --------------------------- |
| Tab    | Focus the trigger; it opens |
| Escape | Closes it                   |

## Accessibility

Radix gives the content `role="tooltip"` and points the trigger's `aria-describedby` at it. A tooltip describes; it never names. An icon-only control still needs its own `label`.

## Tokens used

`--tooltip-delay`, `--tooltip-skip`, `--space-1`, `--z-tooltip`, `--space-2`, `--space-half`, `--space-0`, `--sidebar-min`, `--radius-popover`, `--radius-control`, `--surface-3`, `--shadow-popover`, `--text`, `--text-muted`, `--border-width`, `--border`, `--font-ui`, `--font-mono`, `--text-sm`, `--text-xs`, `--leading-ui`

## Do / don't

- Do: give every icon-only control a tooltip naming what it does, with its keys.
- Don't: put links, buttons or anything interactive in a tooltip; that is a Popover.
