import type { CaseIndex, EdgeKind } from "@burn/case-model";

/** Past this many links the graph draws its backbone until a node is hovered or picked. */
export const DENSE_LINKS = 4_000;

/** What says most about where a node belongs: money first, then what was signed, then paperwork. */
const RANK: Record<EdgeKind, number> = {
  funds: 0,
  launches: 1,
  "pays-fee-for": 2,
  signs: 2,
  cosigns: 2,
  supports: 3,
  contradicts: 3,
  cites: 3,
  "derived-from": 3,
  wikilink: 3,
  mentions: 4,
};

/**
 * BW-06-45: the links a case is laid out by, at every size. Each node has one home link, by the
 * kind that says most about it: a wallet goes to the least busy of the busier wallets it trades
 * with, never to the one hub that touches everything; a transaction to the wallet that signed it; a
 * note to what it is about, so no note gathers the wallets it lists. Each hub's burst is then tied
 * to a larger one it has a link to. The links make one tree for each part of the case, so parts
 * that nothing links stand apart. They depend on the case alone, so a filter never changes them.
 */
export function backboneOf(index: CaseIndex): ReadonlySet<string> {
  const { graph } = index;
  const money = new Map<string, number>();
  // The best link of each pair, held by both its ends.
  const near = new Map<string, Map<string, { link: string; rank: number }>>();
  graph.forEachNode((node) => near.set(node, new Map()));
  graph.forEachEdge((link, { kind }, from, to) => {
    if (from === to) return;
    const rank = RANK[kind];
    const held = near.get(from)?.get(to);
    if (held && held.rank <= rank) return;
    near.get(from)?.set(to, { link, rank });
    near.get(to)?.set(from, { link, rank });
    if (rank === 0) {
      money.set(from, (money.get(from) ?? 0) + 1);
      money.set(to, (money.get(to) ?? 0) + 1);
    }
  });
  const busier = (a: string, b: string) =>
    (money.get(a) ?? 0) - (money.get(b) ?? 0) ||
    (near.get(a)?.size ?? 0) - (near.get(b)?.size ?? 0) ||
    (a > b ? 1 : -1);

  const chosen = new Set<string>();
  const above = new Map<string, string>();
  const top = (node: string) => {
    let at = node;
    for (let up = above.get(at); up !== undefined; up = above.get(at)) at = up;
    // The next look-up goes straight there.
    for (let from = node; from !== at; ) {
      const up = above.get(from) as string;
      above.set(from, at);
      from = up;
    }
    return at;
  };
  for (const [node, others] of near) {
    let home: { link: string; rank: number; to: string } | undefined;
    for (const [to, { link, rank }] of others) {
      if (busier(to, node) < 0) continue;
      if (home && (rank > home.rank || (rank === home.rank && busier(to, home.to) > 0))) continue;
      home = { link, rank, to };
    }
    if (!home) continue;
    chosen.add(home.link);
    above.set(node, home.to);
  }
  // The bursts that a link still joins, the strongest kind first.
  const between = [...near].flatMap(([node, others]) =>
    [...others].flatMap(([to, { link, rank }]) =>
      node < to && !chosen.has(link) ? [{ link, rank, from: node, to }] : [],
    ),
  );
  between.sort((a, b) => a.rank - b.rank);
  for (const { link, from, to } of between) {
    const [a, b] = [top(from), top(to)];
    if (a === b) continue;
    chosen.add(link);
    above.set(a, b);
  }
  return chosen;
}
