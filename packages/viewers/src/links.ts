import { type CaseIndex, mentionable, resolveName } from "@burn/case-model";
import type { ViewerItem } from "./types";

/** What the words of a file point at in its case. */
export interface CaseLinks {
  /** What a `[[link]]` to this name opens, or null when nothing in the case has the name. */
  linked(name: string): ViewerItem | null;
  /** What text that isn't a link names by itself: a file, an address, a signature or a record's id. */
  named(text: string): ViewerItem | null;
}

const fileOf = (path: string): ViewerItem => ({
  type: "file",
  id: path,
  title: path.slice(path.lastIndexOf("/") + 1),
});

/** A note opens as its file. Anything else is picked, so the map, the graph and the Inspector show it. */
function itemOf(index: CaseIndex, id: string | undefined): ViewerItem | null {
  if (id === undefined || !index.graph.hasNode(id)) return null;
  const node = index.graph.getNodeAttributes(id);
  return node.kind === "note" ? fileOf(node.path) : { type: "node", id, title: node.label };
}

/** The case's links, resolved as its index resolved them: a click goes where the graph's line goes. */
export const linksIn = (index: CaseIndex): CaseLinks => ({
  linked: (name) => itemOf(index, resolveName(index, name)),
  // One ordinary word can be a note's name by chance, so it is never taken for one.
  named: (text) => {
    if (index.files.has(text)) return fileOf(text);
    return mentionable(text) ? itemOf(index, resolveName(index, text)) : null;
  },
});
