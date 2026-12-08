# ScrollArea

**Layer:** atom · **Ticket:** BW-02-C05 · **Milestone:** M2

## Purpose

A scroll container with `--scrollbar-size` scrollbars in `--scrollbar-thumb` / `--scrollbar-thumb-hover` on a transparent track (Radix ScrollArea).

## Props

| Prop       | Type                   | Default | Notes                                                                     |
| ---------- | ---------------------- | ------- | ------------------------------------------------------------------------- |
| `axis`     | `'y' \| 'x' \| 'both'` | `'y'`   | Which scrollbars it can show; they appear only when the content overflows |
| `children` | `ReactNode`            | –       | The scrolling content                                                     |

Other HTML attributes (`aria-label`, `id`, `className`, `style`) go to the root. The root fills the box its parent gives it: make it a flex or grid item, or size it with a `className`.

## States

| State   | Looks like                                                                    | Story     |
| ------- | ----------------------------------------------------------------------------- | --------- |
| default | `--scrollbar-thumb` pill on a transparent track                               | `Default` |
| hover   | Thumb turns `--scrollbar-thumb-hover` while the pointer is over the scrollbar | `Hover`   |

`AllStates` shows the y, x and both axes.

## Keyboard

| Key                        | Does                                                |
| -------------------------- | --------------------------------------------------- |
| Tab                        | Focuses the scrolling viewport (1px `--focus-ring`) |
| ↑ / ↓ / ← / →              | Scrolls by a line                                   |
| Page Up / Page Down, Space | Scrolls by a page                                   |
| Home / End                 | Scrolls to the start or end                         |

## Accessibility

The viewport is focusable (`tabindex="0"`), so keyboard users can scroll it (axe `scrollable-region-focusable`). Name the region with `aria-label` when its content doesn't name itself. Scrollbars are hidden from assistive technology; the viewport scrolls natively.

## Tokens used

`--scrollbar-size`, `--scrollbar-thumb`, `--scrollbar-thumb-hover`, `--radius-pill`, `--space-0`, `--motion-fast`, `--ease`, `--focus-width`, `--focus-ring`, `--focus-offset`

## Do / don't

- Do: use it for every scrolling region in panes and popovers.
- Don't: nest two ScrollAreas on the same axis.
- Don't: style a native scrollbar anywhere else.
