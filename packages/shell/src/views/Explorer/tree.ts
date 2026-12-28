import type { CaseEntry } from "@burn/case-model";
import type { TreeNode } from "@burn/ui";

/** As a person counts: 2 before 10, whatever the case of the letters. */
const { compare } = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

type Folder = TreeNode & { children: Folder[]; count: number };

/** A case's files as a tree: folders first, each with how many files it holds all the way down. */
export function treeOf(entries: readonly CaseEntry[]): TreeNode[] {
  const top: Folder = { path: "", name: "", kind: "folder", children: [], count: 0 };
  const folders = new Map<string, Folder>([["", top]]);
  const add = (path: string, kind: TreeNode["kind"]): Folder => {
    const cut = path.lastIndexOf("/");
    const node: Folder = { path, name: path.slice(cut + 1), kind, children: [], count: 0 };
    folderAt(path.slice(0, Math.max(cut, 0))).children.push(node);
    return node;
  };
  // A folder is made the first time anything needs it, so the order of the list doesn't matter.
  function folderAt(path: string): Folder {
    const known = folders.get(path);
    if (known) return known;
    const made = add(path, "folder");
    folders.set(path, made);
    return made;
  }
  for (const { kind, path } of entries) {
    if (kind === "folder") folderAt(path);
    else add(path, "file");
  }
  const finish = (folder: Folder) => {
    for (const node of folder.children) {
      if (node.kind === "folder") finish(node);
      folder.count += node.kind === "folder" ? node.count : 1;
    }
    folder.children.sort(
      (a, b) =>
        Number(a.kind === "file") - Number(b.kind === "file") ||
        compare(a.name, b.name) ||
        (a.path < b.path ? -1 : 1),
    );
  };
  finish(top);
  const plain = ({ path, name, kind, children, count }: Folder): TreeNode =>
    kind === "file"
      ? { path, name, kind }
      : { path, name, kind, count, children: children.map(plain) };
  return top.children.map(plain);
}
