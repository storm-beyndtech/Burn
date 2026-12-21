# FilterPanel

**Layer:** organism · **Ticket:** BW-06-C12 · **Milestone:** M6

## Purpose

The generic filter stack: value groups, range sliders and colour-group rules, with reset. The graph view's filters (BW-06-11) and colour groups (BW-06-12) render through it.

## Props

| Prop          | Type                                               | Default  | Notes                                                              |
| ------------- | -------------------------------------------------- | -------- | ------------------------------------------------------------------ |
| `groups`      | `{ id, title, options, selected }[]`               | required | One FilterGroup each, under Values                                 |
| `sliders`     | `{ id, label, value, min, max, step?, format? }[]` | required | One Slider each, under Ranges                                      |
| `colorGroups` | `{ query, token, error? }[]`                       | –        | Given, the Colour groups section shows, with an add button         |
| `onChange`    | `(change: FilterPanelChange) => void`              | required | One typed edit: a group, a slider, a colour-group edit, or `reset` |

The panel holds no filter state: the view applies each change, and decides what reset means (it knows the defaults). Only which sections are collapsed lives in the panel.

## States

| State   | Looks like                                                 | Story     |
| ------- | ---------------------------------------------------------- | --------- |
| default | Head with reset; Values, Ranges and Colour groups sections | `Default` |
| empty   | `No filters for this view`, no reset                       | `Empty`   |

## Keyboard

Tab moves through reset, each section header, and the controls inside it. Enter or Space on a header collapses or opens its section.

## Accessibility

Each section is a disclosure (SectionHeader with `aria-expanded` and `aria-controls`); a collapsed body is `hidden`. Groups are fieldsets, sliders and rows name their controls.

## Tokens used

`--text`, `--text-faint`, `--text-md`, `--text-sm`, `--weight-semibold`, `--leading-ui`, `--control-sm`, `--space-0`, `--space-1`, `--space-3`.

## Do / don't

- Do: keep the panel's sections in this order; analysts learn where things are.
- Don't: keep a second copy of the filters in the panel; the view's state is the one truth.
