import {
  type Column,
  DataTable,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  MiddleTruncate,
  PaneHeader,
  Toolbar,
  ToolbarGroup,
} from "@burn/ui";
import { useMemo, useState } from "react";
import { CodeViewer } from "../CodeViewer";
import { type CaseLinks, linksIn } from "../links";
import type { ViewerItem, ViewerProps } from "../types";
import { textOf, useFile } from "../useFile";
import styles from "./CsvViewer.module.css";
import { comparing, kindOf, type Record, recordsOf, separatorOf } from "./table";

export type CsvViewerProps = {
  /** The file's path: the pane's title. */
  path: string;
  /** The file as it is. */
  text: string;
  /** What the values name. Leave it out while the case loads. */
  links?: CaseLinks | null;
  /** Picks, or opens, what a value names. */
  onOpen: (item: ViewerItem) => void;
  /** The line to bring into view and mark, counted from 1. A new object goes there again. */
  place?: { line?: number } | undefined;
  loading?: boolean;
  /** Why it couldn't be read, word for word. */
  error?: string;
  /** Tries again after an error. Leave it out when trying again can't help. */
  onRetry?: () => void;
  className?: string;
};

/** The widest a column of words gets, in characters. A longer value is cut, and whole in its title. */
const WIDEST = 48;
/** An address shown as its ends: `EiSz…5VQJ`. */
const ENDS = 11;
/** Room beside a title for the arrow of a sort. */
const ARROW = 4;
/** Rows read for a column's width. Every row is read for its kind. */
const SAMPLE = 500;

function columnsOf(
  head: Record,
  rows: readonly Record[],
  links: CaseLinks | null,
  onOpen: CsvViewerProps["onOpen"],
): Column<Record>[] {
  const count = rows.reduce((most, { cells }) => Math.max(most, cells.length), head.cells.length);
  return Array.from({ length: count }, (_, at): Column<Record> => {
    const title = head.cells[at] ?? "";
    const kind = kindOf(rows.map(({ cells }) => cells[at] ?? ""));
    const longest = rows
      .slice(0, SAMPLE)
      .reduce((most, { cells }) => Math.max(most, cells[at]?.length ?? 0), 0);
    return {
      key: String(at),
      title,
      width: Math.max(title.length + ARROW, kind === "key" ? ENDS : Math.min(longest, WIDEST)),
      ...(kind === "number" && { align: "end" }),
      compare: comparing(kind, at),
      cell: ({ cells }) => {
        const value = cells[at] ?? "";
        if (value === "") return null;
        const shown =
          kind === "key" ? (
            // Not Address: a tooltip for each of a few hundred cells is what made the scroll slow.
            <span title={value}>
              <MiddleTruncate value={value} head={4} tail={4} />
            </span>
          ) : (
            <span {...(value.length > WIDEST && { title: value })}>{value}</span>
          );
        // A number names nothing, whatever a note is called.
        const item = kind === "number" ? null : (links?.named(value) ?? null);
        if (!item) return shown;
        return (
          <button type="button" className={styles.link} onClick={() => onOpen(item)}>
            {shown}
          </button>
        );
      },
    };
  });
}

const lineOf = ({ line }: Record) => line;

/** A CSV or TSV file as a table: every value as the file has it, and what the case knows a click away. */
export function CsvViewer({
  path,
  text,
  links = null,
  onOpen,
  place,
  loading = false,
  error,
  onRetry,
  className,
}: CsvViewerProps) {
  const [raw, setRaw] = useState(false);
  const read = useMemo(() => {
    try {
      const [head, ...rows] = recordsOf(text, separatorOf(text));
      return { head, rows };
    } catch (reason) {
      return { rows: [], problem: (reason as Error).message };
    }
  }, [text]);
  const columns = useMemo(
    () => (read.head ? columnsOf(read.head, read.rows, links, onOpen) : []),
    [read, links, onOpen],
  );
  const at = useMemo(
    () => (place?.line === undefined ? undefined : { number: place.line }),
    [place],
  );

  const shown = error === undefined && !loading && text !== "";
  let body = <EmptyState icon="info" title="This file is empty" />;
  if (error !== undefined) {
    body = (
      <ErrorState
        title="The file couldn't be read"
        detail={error}
        {...(onRetry !== undefined && { onRetry })}
      />
    );
  } else if (loading) body = <LoadingState rows={6} label="Loading the file" />;
  // A file that isn't a table after all is still text.
  else if (shown && (raw || read.problem !== undefined)) {
    body = <CodeViewer untitled title={path} text={text} place={place} />;
  } else if (shown) {
    body = <DataTable label={path} columns={columns} rows={read.rows} number={lineOf} place={at} />;
  }
  return (
    <article
      data-testid="csv-viewer"
      aria-label={path}
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <PaneHeader
        title={path}
        {...(shown && {
          subtitle: read.problem ?? `${read.rows.length.toLocaleString("en")} rows`,
          toolbar: (
            <Toolbar label="Table">
              <ToolbarGroup>
                <IconButton
                  icon="source"
                  label="Show the file's own text"
                  pressed={raw}
                  onClick={() => setRaw(!raw)}
                />
              </ToolbarGroup>
            </Toolbar>
          ),
        })}
      />
      <div className={styles.body}>{body}</div>
    </article>
  );
}

export const isTableFile = (path: string) => /\.(?:csv|tsv)$/i.test(path);

/** The viewer in a tab. The tab has the file's name, so this has its path. */
export function TableTab({ item, index, read, onOpen }: ViewerProps) {
  const { value, ...rest } = useFile(item.id, read, textOf);
  const links = useMemo(() => index && linksIn(index), [index]);
  return (
    <CsvViewer
      path={item.id}
      text={value ?? ""}
      links={links}
      onOpen={onOpen}
      place={item}
      {...rest}
    />
  );
}
