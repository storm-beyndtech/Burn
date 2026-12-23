import type { CaseIndex } from "@burn/case-model";

/** Past this many links the graph draws its backbone until a node is hovered or picked. */
export const DENSE_LINKS = 4_000;

/**
 * BW-06-38: each node's link to the least busy of the nodes busier than itself: a transaction to
 * the wallet it belongs to, that wallet to the hub it deals with, and never everything to the one
 * hub that touches everything. The links make trees, one round each hub. A dense graph is laid out
 * and drawn by them, where every link at once is one solid mass, and more than a laptop's graphics
 * can redraw while the graph moves. They depend on the case alone, so a filter never changes them.
 */
export function backboneOf(index: CaseIndex): ReadonlySet<string> {
  const { graph } = index;
  const busier = (a: string, b: string) => graph.degree(a) - graph.degree(b) || (a > b ? 1 : -1);
  const chosen = new Map<string, { link: string; to: string }>();
  graph.forEachEdge((link, _, from, to) => {
    if (from === to) return;
    const [node, other] = busier(to, from) > 0 ? [from, to] : [to, from];
    const held = chosen.get(node);
    if (!held || (held.to !== other && busier(held.to, other) > 0)) {
      chosen.set(node, { link, to: other });
    }
  });
  return new Set([...chosen.values()].map(({ link }) => link));
}
