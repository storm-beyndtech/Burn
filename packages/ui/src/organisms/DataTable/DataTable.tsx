import { sizes } from "@burn/tokens";
import {
  type CSSProperties,
  memo,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Icon } from "../../atoms/Icon";
import { ScrollArea } from "../../atoms/ScrollArea";
import styles from "./DataTable.module.css";

export type Column<Row> = {
  /** Unique in the table. */
  key: string;
  title: string;
  /** Numbers go to the end, so their digits line up. */
  align?: "start" | "end";
  /** In characters. What is longer is cut, so give the cell a way to be read whole. */
  width: number;
  cell: (row: Row) => ReactNode;
  /** Gives the column's header a button that sorts by it. */
  compare?: (a: Row, b: Row) => number;
};

export type DataTableProps<Row> = {
  /** What the table holds, for a screen reader. */
  label: string;
  columns: readonly Column<Row>[];
  rows: readonly Row[];
  /** What each row is called where it comes from: its line in a file. It stays with the row when sorted. */
  number?: (row: Row) => number;
  /** The row to bring into view and mark, by its `number`. A new object goes there again. */
  place?: { number: number } | undefined;
  className?: string;
};

type Sort = { key: string; down: boolean };

const ROW = Number.parseFloat(sizes.rowHeight);
/** Rows drawn above and below the ones in view, so a quick scroll shows no gap. */
const SPARE = 8;
/** Until the table is measured, a tall screen's worth. */
const UNMEASURED = 40 * ROW;

type LineProps = {
  row: unknown;
  /** Its place among the rows, from 0. */
  at: number;
  columns: readonly Column<unknown>[];
  name: number | undefined;
  marked: boolean;
};

/** One row. While the table scrolls, the rows still in view aren't drawn again. */
const Line = memo(function Line({ row, at, columns, name, marked }: LineProps) {
  return (
    <tr
      aria-rowindex={at + 2}
      data-place={marked || undefined}
      className={styles.row}
      style={{ "--row": at } as CSSProperties}
    >
      {name !== undefined && (
        <th scope="row" className={styles.number}>
          {name}
        </th>
      )}
      {columns.map(({ key, align, cell }) => (
        <td key={key} data-align={align} className={styles.cell}>
          {cell(row)}
        </td>
      ))}
    </tr>
  );
});

/** Rows and columns. Only the rows in view are drawn, so its length doesn't matter. */
export function DataTable<Row>({
  label,
  columns,
  rows,
  number,
  place,
  className,
}: DataTableProps<Row>) {
  const view = useRef<HTMLDivElement>(null);
  const [sort, setSort] = useState<Sort | null>(null);
  const [top, setTop] = useState(0);
  const [height, setHeight] = useState(UNMEASURED);

  const sorted = useMemo(() => {
    const compare = columns.find(({ key }) => key === sort?.key)?.compare;
    if (!compare) return rows;
    return [...rows].sort((a, b) => (sort?.down ? compare(b, a) : compare(a, b)));
  }, [rows, columns, sort]);

  useEffect(() => {
    const element = view.current;
    if (!element) return;
    const measure = () => setHeight(element.clientHeight || UNMEASURED);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Sorting keeps the reader where they are, so only a new place moves the table.
  const order = useRef(sorted);
  order.current = sorted;
  useEffect(() => {
    const element = view.current;
    if (!element || !place || !number) return;
    const at = order.current.findIndex((row) => number(row) === place.number);
    if (at >= 0) element.scrollTop = Math.max(0, (at + 1) * ROW - element.clientHeight / 2);
  }, [place, number]);

  /** Up, then down, then the order it came in. */
  const press = (key: string) =>
    setSort(sort?.key !== key ? { key, down: false } : sort.down ? null : { key, down: true });

  const digits = String(number ? Math.max(0, ...ends(rows).map(number)) : "").length;
  const template = [
    ...(number ? [`calc(${digits}ch + var(--space-6))`] : []),
    ...columns.map(({ width }) => `calc(${width}ch + var(--space-6))`),
  ].join(" ");
  const first = Math.max(0, top - SPARE);
  const last = Math.min(sorted.length, top + Math.ceil(height / ROW) + SPARE);

  return (
    <ScrollArea
      axis="both"
      data-testid="data-table"
      className={[styles.root, className].filter(Boolean).join(" ")}
      viewportRef={view}
      viewport={{
        role: "region",
        "aria-label": label,
        className: styles.view as string,
        onScroll: ({ currentTarget }) => setTop(Math.floor(currentTarget.scrollTop / ROW)),
      }}
    >
      <table
        aria-label={label}
        aria-rowcount={rows.length + 1}
        className={styles.table}
        style={{ "--columns": template, "--rows": sorted.length } as CSSProperties}
      >
        <thead className={styles.head}>
          <tr aria-rowindex={1} className={styles.row}>
            {number && (
              <th scope="col" className={styles.number}>
                #
              </th>
            )}
            {columns.map(({ key, title, align, compare }) => {
              const way = sort?.key === key ? (sort.down ? "descending" : "ascending") : undefined;
              return (
                <th
                  key={key}
                  scope="col"
                  data-align={align}
                  className={styles.cell}
                  {...(way && { "aria-sort": way })}
                >
                  {compare ? (
                    <button type="button" className={styles.sort} onClick={() => press(key)}>
                      <span className={styles.title}>{title}</span>
                      {way && <Icon name={sort?.down ? "move-down" : "move-up"} size="sm" />}
                    </button>
                  ) : (
                    title
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className={styles.body}>
          {sorted.slice(first, last).map((row, i) => {
            const at = first + i;
            const name = number?.(row);
            return (
              <Line
                key={name ?? at}
                row={row}
                at={at}
                columns={columns as readonly Column<unknown>[]}
                name={name}
                marked={name !== undefined && name === place?.number}
              />
            );
          })}
        </tbody>
      </table>
    </ScrollArea>
  );
}

/** The first and the last: numbers go up in the order the rows came in. */
const ends = <Row,>(rows: readonly Row[]): Row[] =>
  rows.length === 0 ? [] : [rows[0] as Row, rows.at(-1) as Row];
