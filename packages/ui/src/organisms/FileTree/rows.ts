/** A file, or a folder with what is in it, in the order they are shown. */
export type TreeNode = {
  /** The path in the case. */
  path: string;
  name: string;
  kind: "file" | "folder";
  children?: readonly TreeNode[];
  /** How many files a folder holds, all the way down. */
  count?: number;
};

/** A row the tree shows: one whose folders are all open. */
export type OpenRow = {
  node: TreeNode;
  depth: number;
  /** The row of the folder it is in; -1 at the top. */
  parent: number;
  /** Its place among the rows beside it, from 1, and how many those are. */
  place: number;
  beside: number;
};

export function openRows(nodes: readonly TreeNode[], expanded: ReadonlySet<string>): OpenRow[] {
  const rows: OpenRow[] = [];
  const add = (beside: readonly TreeNode[], depth: number, parent: number) => {
    beside.forEach((node, index) => {
      const own = rows.push({ node, depth, parent, place: index + 1, beside: beside.length }) - 1;
      if (node.children && expanded.has(node.path)) add(node.children, depth + 1, own);
    });
  };
  add(nodes, 0, -1);
  return rows;
}

/** The folders a path is in, the outermost first. */
export function foldersOf(path: string): string[] {
  const parts = path.split("/");
  return parts.slice(1).map((_, index) => parts.slice(0, index + 1).join("/"));
}

/** The row for a path, or for the nearest folder of it that shows: a shut folder keeps the place. */
export function rowOf(at: ReadonlyMap<string, number>, path: string | undefined): number {
  if (path === undefined) return 0;
  const own = at.get(path);
  if (own !== undefined) return own;
  for (const folder of foldersOf(path).reverse()) {
    const row = at.get(folder);
    if (row !== undefined) return row;
  }
  return 0;
}

/** The most folders held at the top: more would leave a short tree no room. */
const HELD = 5;

/**
 * The open folders the row at the top of the view is in, the outermost first: they stay in sight
 * while their files go by. Each one held covers a row, so the next is judged by the row under it.
 */
export function heldRows(rows: readonly OpenRow[], top: number): number[] {
  const held: number[] = [];
  while (held.length < HELD) {
    const under = top + held.length;
    let at = under;
    for (let row = rows[at]; row && row.depth > held.length; row = rows[at]) at = row.parent;
    if (at < 0 || at >= under) break;
    held.push(at);
  }
  return held;
}

/** How many of them a row has above it once it is at the top. */
export const heldOver = (row: OpenRow | undefined) => Math.min(row?.depth ?? 0, HELD);

/** Where a key goes from a row, or the folder it opens or shuts. Undefined for any other key. */
export function moveFor(
  key: string,
  rows: readonly OpenRow[],
  from: number,
  page: number,
  expanded: ReadonlySet<string>,
): { to: number } | { toggle: string } | undefined {
  const row = rows[from];
  if (!row) return undefined;
  const last = rows.length - 1;
  const folder = row.node.kind === "folder";
  const open = folder && expanded.has(row.node.path);
  switch (key) {
    case "ArrowDown":
      return { to: Math.min(from + 1, last) };
    case "ArrowUp":
      return { to: Math.max(from - 1, 0) };
    case "PageDown":
      return { to: Math.min(from + page, last) };
    case "PageUp":
      return { to: Math.max(from - page, 0) };
    case "Home":
      return { to: 0 };
    case "End":
      return { to: last };
    case "ArrowRight":
      if (folder && !open) return { toggle: row.node.path };
      return { to: rows[from + 1]?.parent === from ? from + 1 : from };
    case "ArrowLeft":
      if (open) return { toggle: row.node.path };
      return { to: row.parent < 0 ? from : row.parent };
    default:
      return undefined;
  }
}

/**
 * The next row whose name starts with what was typed. More letters stay on a row that still fits.
 * One letter again and again goes from match to match, unless a name starts that way: `00_CASE.md`.
 */
export function typedRow(rows: readonly OpenRow[], from: number, typed: string): number {
  const text = typed.toLowerCase();
  const next = (find: string, start: number) => {
    for (let step = 0; step < rows.length; step += 1) {
      const at = (start + step) % rows.length;
      if (rows[at]?.node.name.toLowerCase().startsWith(find)) return at;
    }
    return undefined;
  };
  const whole = next(text, text.length > 1 ? from : from + 1);
  if (whole !== undefined) return whole;
  const same = [...text].every((letter) => letter === text[0]);
  return (same ? next(text.slice(0, 1), from + 1) : undefined) ?? from;
}
