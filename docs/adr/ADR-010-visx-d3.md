# ADR-010: visx + d3 for charts, ECharts as fallback

- **Status:** accepted
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
Charts must look native to the app and share one data and selection layer.

## Decision
visx (MIT) for timeline, heatmap and waterfall. d3-sankey (ISC) for Sankey layout. d3-scale, d3-time and d3-array for maths. Apache ECharts only if a view can't meet its perf budget.

## Alternatives considered
Recharts (hard to skin fully), Highcharts (commercial), Plotly (heavy), Nivo (opinionated look).

## Consequences
Every pixel comes from tokens. It's more code per chart than a chart kit, which is fine for five views.
