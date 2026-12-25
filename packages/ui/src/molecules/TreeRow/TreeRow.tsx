import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from "react";
import { FileIcon } from "../../atoms/FileIcon";
import { Icon } from "../../atoms/Icon";
import { VisuallyHidden } from "../../atoms/VisuallyHidden";
import styles from "./TreeRow.module.css";

export type TreeRowProps = Omit<ComponentPropsWithoutRef<"div">, "children" | "role"> & {
  /** How deep it is: 0 at the top. */
  depth: number;
  label: string;
  /** The path in the case, which says what kind of file it is. */
  path: string;
  kind: "file" | "folder";
  /** A folder whose files show. */
  expanded?: boolean;
  /** The file on screen now. */
  selected?: boolean;
  /** Where the keys are, while the tree has the focus. */
  focused?: boolean;
  /** What stands at the end of the row: a count, a mark. */
  decorations?: ReactNode;
};

/** A name longer than this may be cut, and then keeps its last few letters. */
const LONG = 12;
const TAIL = 6;

/**
 * The name, its last letters if it is long, and the ending the glyph already tells. Files of a case
 * often start alike and differ at the end, so the cut goes before that. A dot file's name is all name.
 */
const parts = (label: string, kind: TreeRowProps["kind"]) => {
  const dot = kind === "file" ? label.lastIndexOf(".") : -1;
  const ending = dot > 0 ? label.slice(dot) : "";
  // By code point, so an emoji is never cut in half.
  const letters = Array.from(dot > 0 ? label.slice(0, dot) : label);
  const cut = letters.length > LONG ? letters.length - TAIL : letters.length;
  return { name: letters.slice(0, cut).join(""), tail: letters.slice(cut).join(""), ending };
};

/**
 * One row of the tree. The tree around it has the focus and the keys (FileTree): the row shows where
 * they are, and takes the pointer.
 */
export function TreeRow({
  depth,
  label,
  path,
  kind,
  expanded = false,
  selected = false,
  focused = false,
  decorations,
  className,
  style,
  ...props
}: TreeRowProps) {
  const { name, tail, ending } = parts(label, kind);
  const folder = kind === "folder";
  return (
    // biome-ignore lint/a11y/useFocusableInteractive: the tree keeps the focus and names this row with aria-activedescendant.
    <div
      data-testid="tree-row"
      {...props}
      role="treeitem"
      aria-level={depth + 1}
      aria-expanded={folder ? expanded : undefined}
      aria-selected={selected}
      data-focused={focused || undefined}
      className={[styles.root, className].filter(Boolean).join(" ")}
      style={{ ...style, "--depth": depth } as CSSProperties}
    >
      <span className={styles.chevron}>
        {folder && <Icon name={expanded ? "chevron-down" : "chevron-right"} size="sm" />}
      </span>
      <FileIcon path={path} kind={kind} open={expanded} />
      {tail ? (
        <span className={styles.name} title={label}>
          {/* Its pieces are laid side by side, and would be read out with gaps between them. */}
          <VisuallyHidden>{label}</VisuallyHidden>
          <span className={styles.pieces} aria-hidden="true">
            <span className={styles.start}>{name}</span>
            <span className={styles.tail}>{tail}</span>
            <span className={styles.ending}>{ending}</span>
          </span>
        </span>
      ) : (
        <span className={styles.name} title={label}>
          {name}
          {ending && <span className={styles.ending}>{ending}</span>}
        </span>
      )}
      {decorations !== undefined && <span className={styles.end}>{decorations}</span>}
    </div>
  );
}
