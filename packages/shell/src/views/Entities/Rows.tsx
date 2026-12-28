import { sizes } from "@burn/tokens";
import { MiddleTruncate, Mono, ScrollArea } from "@burn/ui";
import { JOB_LABEL, whenText } from "@burn/viz";
import { type KeyboardEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { useScrollMemory, type ViewStateStore } from "../../layout/view-state";
import styles from "./Entities.module.css";
import type { Entity } from "./list";

const ROW = Number.parseFloat(sizes.rowHeight);
/** Rows drawn above and below the ones in view, so a quick scroll shows no gap. */
const SPARE = 8;
/** Until the list is measured, a tall screen's worth. */
const UNMEASURED = 40 * ROW;

/** A day alone when that is all the case gives; the year is in the row's title. */
const short = ({ time, day }: NonNullable<Entity["when"]>) =>
  new Date(time)
    .toISOString()
    .slice(5, day ? 10 : 16)
    .replace("T", " ");

const titleOf = ({ name, address, job, when }: Entity) =>
  [name, address, job?.rule, when && whenText(when.time, when.day !== undefined)]
    .filter(Boolean)
    .join("\n");

type RowsProps = {
  items: readonly Entity[];
  label: string;
  /** What is selected, here or in any other view. */
  selected: ReadonlySet<string>;
  onPick: (id: string) => void;
  /** Where the list is scrolled to is kept under this. */
  placeKey: string;
  memory: ViewStateStore;
};

/** One line for each, and only those in view are drawn, so the size of a case doesn't matter. */
export function Rows({ items, label, selected, onPick, placeKey, memory }: RowsProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const remember = useScrollMemory<HTMLDivElement>(placeKey, memory);
  const hold = useCallback(
    (element: HTMLDivElement | null) => {
      viewport.current = element;
      remember(element);
    },
    [remember],
  );
  const id = useId();
  const [top, setTop] = useState(0);
  const [height, setHeight] = useState(UNMEASURED);
  const [keysOn, setKeysOn] = useState<string>();
  const kept = items.findIndex((item) => item.id === keysOn);
  const picked = kept < 0 ? items.findIndex((item) => selected.has(item.id)) : kept;
  const current = Math.max(picked, 0);
  const first = Math.max(0, Math.min(top, items.length) - SPARE);
  const last = Math.min(items.length, top + Math.ceil(height / ROW) + SPARE);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const measure = () => {
      setHeight(element.clientHeight || UNMEASURED);
      setTop(Math.floor(element.scrollTop / ROW));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const go = (row: number) => {
    const to = Math.min(Math.max(row, 0), items.length - 1);
    setKeysOn(items[to]?.id);
    const element = viewport.current;
    if (!element) return;
    if (to * ROW < element.scrollTop) element.scrollTop = to * ROW;
    else if ((to + 1) * ROW > element.scrollTop + element.clientHeight)
      element.scrollTop = (to + 1) * ROW - element.clientHeight;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const page = Math.max(1, Math.floor(height / ROW) - 1);
    const to: Record<string, number> = {
      ArrowDown: current + 1,
      // Off the top it is the field's.
      ArrowUp: current - 1,
      PageDown: current + page,
      PageUp: current - page,
      Home: 0,
      End: items.length - 1,
    };
    const row = to[event.key];
    const item = items[current];
    if (event.key === "ArrowUp" && current === 0) return;
    if (row !== undefined) go(row);
    else if ((event.key === "Enter" || event.key === " ") && item) onPick(item.id);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <ScrollArea
      viewportRef={hold}
      viewport={{
        role: "listbox",
        "aria-label": label,
        "aria-activedescendant":
          current >= first && current < last ? `${id}-${current}` : undefined,
        className: styles.view,
        onScroll: ({ currentTarget }) => setTop(Math.floor(currentTarget.scrollTop / ROW)),
        onKeyDown,
        onFocus: () => setKeysOn((now) => now ?? items[current]?.id),
      }}
    >
      <div className={styles.rows} style={{ height: items.length * ROW }} role="presentation">
        {items.slice(first, last).map((item, at) => {
          const row = first + at;
          return (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the list has the focus and the keys.
            // biome-ignore lint/a11y/useFocusableInteractive: the list has the focus and the keys.
            <div
              key={item.id}
              id={`${id}-${row}`}
              role="option"
              aria-selected={selected.has(item.id)}
              aria-setsize={items.length}
              aria-posinset={row + 1}
              data-on={row === current || undefined}
              className={styles.row}
              style={{ top: row * ROW }}
              title={titleOf(item)}
              onClick={() => {
                setKeysOn(item.id);
                onPick(item.id);
              }}
            >
              {item.name === undefined ? (
                <Mono size="sm" className={styles.address}>
                  <MiddleTruncate value={item.address} head={6} tail={4} />
                </Mono>
              ) : (
                <span className={styles.name}>{item.name}</span>
              )}
              <span className={styles.end}>
                {item.job ? JOB_LABEL[item.job.kind] : item.when && short(item.when)}
              </span>
            </div>
          );
        })}
      </div>
    </ScrollArea>
  );
}
