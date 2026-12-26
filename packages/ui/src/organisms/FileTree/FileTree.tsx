import { sizes } from "@burn/tokens";
import {
  type KeyboardEvent,
  type Ref,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { ScrollArea } from "../../atoms/ScrollArea";
import { TreeRow } from "../../molecules/TreeRow";
import styles from "./FileTree.module.css";
import {
  heldOver,
  heldRows,
  moveFor,
  type OpenRow,
  openRows,
  rowOf,
  type TreeNode,
  typedRow,
} from "./rows";

export type FileTreeProps = {
  nodes: readonly TreeNode[];
  /** What the tree holds, for a screen reader. */
  label: string;
  /** The paths of the open folders. */
  expanded: ReadonlySet<string>;
  onExpandedChange: (expanded: ReadonlySet<string>) => void;
  /** The path of the file on screen now. It is brought into view when it changes. */
  selected?: string;
  /** A click or Space looks at a file; a double click or Enter keeps it (`pin`). */
  onOpen: (path: string, how: { pin: boolean }) => void;
  /** The element that scrolls, to keep its place while the tree is away. */
  viewportRef?: Ref<HTMLDivElement>;
  className?: string;
};

const ROW = Number.parseFloat(sizes.rowHeight);
/** Rows drawn above and below the ones in view, so a quick scroll shows no gap. */
const SPARE = 8;
/** Until the tree is measured, a tall screen's worth. */
const UNMEASURED = 40 * ROW;
/** Letters typed closer together than this, in ms, make one word. */
const WORD = 700;

/**
 * The files of a case as a tree. Only the rows in view are drawn, so its size doesn't matter. The
 * tree itself has the focus and names the row the keys are on: shutting a folder or scrolling a row
 * away never loses it (ADR-047).
 */
export function FileTree({
  nodes,
  label,
  expanded,
  onExpandedChange,
  selected,
  onOpen,
  viewportRef,
  className,
}: FileTreeProps) {
  const id = useId();
  const view = useRef<HTMLDivElement>(null);
  useImperativeHandle(viewportRef, () => view.current as HTMLDivElement, []);
  const rows = useMemo(() => openRows(nodes, expanded), [nodes, expanded]);
  const at = useMemo(() => new Map(rows.map(({ node }, index) => [node.path, index])), [rows]);

  const [keysOn, setKeysOn] = useState<string>();
  const [ring, setRing] = useState(false);
  const pointer = useRef(false);
  const typed = useRef({ text: "", time: 0 });
  const current = rowOf(at, keysOn ?? selected);

  const [top, setTop] = useState(0);
  /** The first row wholly in view. */
  const [whole, setWhole] = useState(0);
  const held = useMemo(() => heldRows(rows, whole), [rows, whole]);
  const [height, setHeight] = useState(UNMEASURED);
  const first = Math.max(0, top - SPARE);
  const last = Math.min(rows.length, top + Math.ceil(height / ROW) + SPARE);

  useEffect(() => {
    const element = view.current;
    if (!element) return;
    const measure = () => setHeight(element.clientHeight || UNMEASURED);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const show = useCallback(
    (row: number) => {
      const element = view.current;
      if (!element) return;
      // Below the folders held at the top, which would cover it.
      const start = (row - heldOver(rows[row])) * ROW;
      const end = (row + 1) * ROW;
      if (start < element.scrollTop) element.scrollTop = start;
      else if (end > element.scrollTop + element.clientHeight)
        element.scrollTop = end - element.clientHeight;
    },
    [rows],
  );

  // Once for each file that comes on screen, as soon as its folders are open.
  const shown = useRef<string>(undefined);
  useEffect(() => {
    if (selected === shown.current) return;
    const row = selected === undefined ? undefined : at.get(selected);
    if (selected !== undefined && row === undefined) return;
    shown.current = selected;
    if (row === undefined) return;
    setKeysOn(selected);
    show(row);
  }, [selected, at, show]);

  const toggle = (path: string) => {
    const next = new Set(expanded);
    if (!next.delete(path)) next.add(path);
    onExpandedChange(next);
  };
  const go = (row: number) => {
    setKeysOn(rows[row]?.node.path);
    show(row);
  };
  const act = (node: TreeNode, pin: boolean) =>
    node.kind === "folder" ? toggle(node.path) : onOpen(node.path, { pin });

  const onKeyDown = (event: KeyboardEvent) => {
    const node = rows[current]?.node;
    if (!node || event.ctrlKey || event.metaKey || event.altKey) return;
    const { key } = event;
    const word = event.timeStamp - typed.current.time < WORD ? typed.current.text : "";
    const page = Math.max(1, Math.floor(height / ROW) - 1);
    const move = moveFor(key, rows, current, page, expanded);
    if (move && "to" in move) go(move.to);
    else if (move) toggle(move.toggle);
    else if (key === "Enter") act(node, true);
    else if (key === " " && word === "") act(node, false);
    else if (key.length === 1) {
      typed.current = { text: word + key, time: event.timeStamp };
      go(typedRow(rows, current, word + key));
    } else return;
    if (move || key === "Enter") typed.current = { text: "", time: 0 };
    event.preventDefault();
    setKeysOn((now) => now ?? node.path);
    setRing(true);
  };

  const look = (node: TreeNode, { depth }: OpenRow) => ({
    depth,
    label: node.name,
    path: node.path,
    kind: node.kind,
    expanded: expanded.has(node.path),
    selected: node.path === selected,
    ...(node.count !== undefined && { decorations: node.count.toLocaleString("en-US") }),
  });

  return (
    <ScrollArea
      className={[styles.root, className].filter(Boolean).join(" ")}
      viewportRef={view}
      viewport={{
        ...{ "data-testid": "file-tree" },
        role: "tree",
        "aria-label": label,
        "aria-activedescendant":
          current >= first && current < last ? `${id}-${current}` : undefined,
        className: styles.view,
        onScroll: ({ currentTarget: { scrollTop } }) => {
          setTop(Math.floor(scrollTop / ROW));
          setWhole(Math.ceil(scrollTop / ROW));
        },
        onKeyDown,
        onPointerDown: (event) => {
          // A press gives the tree the focus next, unless it has it: then no ring, as in any list.
          pointer.current = document.activeElement !== event.currentTarget;
          setRing(false);
        },
        onFocus: () => {
          setRing(!pointer.current);
          pointer.current = false;
        },
        onBlur: () => setRing(false),
      }}
    >
      <div className={styles.rows} style={{ height: rows.length * ROW }}>
        {held.length > 0 && (
          // The same folders are rows of the tree below, so these are only for the eye and the pointer.
          <div className={styles.held} aria-hidden="true" data-testid="held-folders">
            {held.map((row, index) => {
              const open = rows[row];
              if (!open) return null;
              return (
                <TreeRow
                  key={open.node.path}
                  className={styles.row as string}
                  style={{ top: index * ROW }}
                  {...look(open.node, open)}
                  onClick={() => go(row)}
                />
              );
            })}
          </div>
        )}
        {rows.slice(first, last).map((open, index) => {
          const { node, place, beside } = open;
          const row = first + index;
          return (
            <TreeRow
              key={node.path}
              id={`${id}-${row}`}
              className={styles.row as string}
              style={{ top: row * ROW }}
              {...look(node, open)}
              focused={ring && row === current}
              aria-setsize={beside}
              aria-posinset={place}
              onClick={(event) => {
                setKeysOn(node.path);
                // The second click of a double click: the first has opened or shut the folder.
                if (node.kind === "folder" && event.detail > 1) return;
                act(node, false);
              }}
              onDoubleClick={() => node.kind === "file" && act(node, true)}
            />
          );
        })}
      </div>
    </ScrollArea>
  );
}
