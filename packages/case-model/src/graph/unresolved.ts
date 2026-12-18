import type { CaseIndex } from "./index";
import type { SourcePosition } from "./types";

/**
 * Links to nothing (BW-04-15). A `[[name]]` the case can't resolve is an `unresolved` placeholder
 * node, so the gap shows where it was written; when a file the name resolves to appears, the index
 * moves every edge to the real node and the placeholder goes, and it comes back if the file goes.
 * This is one of three different gaps, never merged: a link to nothing (here), a claim's citation
 * of an observation the case doesn't hold (a `missing` Citation, BW-04-21), and a chain read that
 * fails (`burn verify`, M5).
 */
export interface UnresolvedLink {
  /** The placeholder's node id: `unresolved:<name>`. */
  id: string;
  /** The name as written. */
  name: string;
  /** Every place that links to it: by file, line, then column. */
  sources: SourcePosition[];
  /** The edges that end at it (or start at it, for a transfer naming a missing note), by id. */
  edges: string[];
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const byPosition = (a: SourcePosition, b: SourcePosition) =>
  byText(a.file, b.file) || a.line - b.line || a.column - b.column;

/** Every link to nothing in the case, by name, then id. */
export function unresolvedLinks(index: CaseIndex): UnresolvedLink[] {
  const { graph } = index;
  const links: UnresolvedLink[] = [];
  for (const id of index.nodesByKind.get("unresolved") ?? []) {
    if (!graph.hasNode(id)) continue;
    const node = graph.getNodeAttributes(id);
    if (node.kind !== "unresolved") continue;
    links.push({
      id,
      name: node.target,
      sources: [...node.sources].sort(byPosition),
      edges: graph.edges(id).sort(byText),
    });
  }
  return links.sort((a, b) => byText(a.name, b.name) || byText(a.id, b.id));
}
