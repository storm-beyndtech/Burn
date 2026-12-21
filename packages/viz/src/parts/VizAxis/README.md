# VizAxis

**Layer:** viz · **Ticket:** BW-06-C17 · **Milestone:** M6

## Purpose

Axis ticks and labels styled from tokens, for every chart in `viz`.

Ticks and positions come from a `d3-scale` scale (ISC, ADR-010). It doesn't use `@visx/axis`: visx 4 depends on `d3-delaunay`, which brings in `robust-predicates` under the Unlicense, a licence outside ADR-041's list; that's Storm's decision.

## Props

| Prop          | Type                                     | Default     | Notes                                                 |
| ------------- | ---------------------------------------- | ----------- | ----------------------------------------------------- |
| `scale`       | a d3 scale (`scaleLinear`, `scaleUtc`)   | required    | Gives the ticks, their places and the default format  |
| `orientation` | `'top' \| 'bottom' \| 'left' \| 'right'` | required    | Ticks point away from the chart                       |
| `format`      | `(value) => string`                      | the scale's | Gets a tick as the scale gives it: a number or a Date |

Render it inside the chart's SVG, placed with a `g` transform at the chart's edge. Six ticks across, five down, so Mono labels never touch.

## States

| State   | Looks like                                   | Story     |
| ------- | -------------------------------------------- | --------- |
| default | Strong 1px line and ticks, muted Mono labels | `Default` |

## Keyboard

None.

## Accessibility

Part of the chart's SVG; the chart names itself (`role="img"` and a label) and gives its numbers another way (a table or the VizTooltip rows).

## Tokens used

`--border-strong`, `--border-width`, `--text-muted`, `--font-mono`, `--text-xs`, `--numeric`.

## Do / don't

- Do: format times with their zone in the chart's caption; the ticks stay short.
- Don't: draw grid lines with the axis; a chart that needs them draws them under its marks.
