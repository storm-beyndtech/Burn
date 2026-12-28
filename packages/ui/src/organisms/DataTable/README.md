# DataTable

**Layer:** organism · **Ticket:** BW-09-C13 · **Milestone:** M9

## Purpose

Rows and columns, of which only those in view are drawn (ADR-049). The header stays, a column can be sorted by, and numbers line up at the end.

## Props

| Prop      | Type                                                   | Default  | Notes                                                                                                                 |
| --------- | ------------------------------------------------------ | -------- | --------------------------------------------------------------------------------------------------------------------- |
| `label`   | `string`                                               | required | What the table holds, for a screen reader                                                                             |
| `columns` | `{ key, title, align?, width, cell(row), compare? }[]` | required | `width` in characters. `compare` gives the header its sort button                                                     |
| `rows`    | `Row[]`                                                | required | In the order of the file                                                                                              |
| `number`  | `(row: Row) => number`                                 | –        | What a row is called where it comes from, such as its line. It goes up with the rows, and stays with each when sorted |
| `place`   | `{ number: number }`                                   | –        | The row to bring into view and mark. A new object goes there again                                                    |

The sort lives in it. A row is as tall as `--row-height`, always.

## States

| State    | Looks like                                                | Story       |
| -------- | --------------------------------------------------------- | ----------- |
| default  | A held header over rows                                   | `Default`   |
| hover    | The row on the hover fill, the title in the text's colour | `Hover`     |
| focus    | A ring on the title                                       | `Focus`     |
| sorted   | An arrow beside the title                                 | `AllStates` |
| at a row | The row on the selection fill                             | `AllStates` |

Loading, empty and error are the viewer's to show.

## Keyboard

Tab reaches the table, which the arrows, Page Up and Page Down scroll, then each title, then what the cells hold. Enter or Space on a title sorts up, then down, then back to the order the rows came in.

## Accessibility

A real table in a named region that scrolls. It says how many rows it has, and each row its place, though only those in view are there. The sorted column says which way.

## Tokens used

`--row-height`, `--font-mono`, `--text-sm`, `--text`, `--text-muted`, `--text-faint`, `--surface-1`, `--hover-bg`, `--selection-bg`, `--border`, `--border-width`, `--space-1`, `--space-3`, `--space-6`, `--weight-regular`, `--z-sticky`, `--focus-width`, `--focus-ring`, `--focus-offset`.

## Do / don't

- Do: give a cell that can be cut a way to be read whole.
- Don't: put something taller than a row in a cell.
