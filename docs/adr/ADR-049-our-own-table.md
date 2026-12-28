# ADR-049: The data table is ours

- **Status:** accepted 2026-12-28. Supersedes ADR-017
- **Date:** 2026-12-28
- **Deciders:** Storm (Victor Nwachukwu)

## Context
ADR-017 chose TanStack Table and TanStack Virtual for tables. Neither is installed. A CSV viewer is the first thing to need one, and what it needs is small: rows of one fixed height, drawn only while in view; a header that stays; a sort by one column. The file tree already draws its rows that way in a few lines (ADR-047).

## Decision
`ui/organisms/DataTable` is our own code: real table elements, rows placed by their number, and one sort at a time that returns to the file's order. Column widths come from the values. What a column means (an address, a number) is the viewer's to say, not the table's.

## Alternatives considered
- **TanStack, as ADR-017 says.** Grouping, pinning, several sorts and rows of different heights. Nothing planned before M12 asks for them.
- **A plain table with every row in the page.** Ten thousand rows of nine columns is ninety thousand cells, and the scroll would show it.

## Consequences
- No new dependency. The props don't show how rows are drawn, so TanStack can still go behind them.
- Columns can't be dragged wider yet. A long value is cut, and shown whole on hover and in the file's own text.
- QueryResultViewer (M11) takes this table.
