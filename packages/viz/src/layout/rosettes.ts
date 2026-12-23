import type Graph from "graphology";
/** Where a node stands. */
export interface Point {
  x: number;
  y: number;
}

/** Room each node takes, in layout units. */
const OWN = 1;
/** Room left round a branch, so neighbouring ones don't touch. */
const GAP = 0.35;

interface Disc {
  /** The disc that holds a node and all its branches. */
  r: number;
  /** Where the node stands from the disc's middle. */
  x: number;
  y: number;
  /** Where each branch's disc stands from the node. */
  branches: { node: string; x: number; y: number }[];
}

/**
 * Rings of discs round a middle of radius `inner`, none overlapping: as many to a ring as fit, and
 * evenly spread. Returns the radius of the outermost ring's far side.
 */
function ring(
  discs: readonly { node: string; r: number }[],
  inner: number,
  put: (node: string, x: number, y: number) => void,
) {
  let edge = inner;
  let from = 0;
  let turn = 0;
  while (from < discs.length) {
    let to = from;
    let most = 0;
    let used = 0;
    // The ring's distance grows with its largest disc, so what is in it is measured again.
    while (to < discs.length) {
      const wide = Math.max(most, (discs[to] as { r: number }).r);
      let sum = 0;
      if (wide === most) sum = used + Math.asin(Math.min(1, discs[to]!.r / (edge + wide)));
      else for (let at = from; at <= to; at++) sum += Math.asin(discs[at]!.r / (edge + wide));
      if (to > from && sum > Math.PI) break;
      most = wide;
      used = sum;
      to++;
    }
    const slack = Math.max(0, (Math.PI - used) / (to - from));
    let angle = turn;
    for (let at = from; at < to; at++) {
      const { node, r } = discs[at] as { node: string; r: number };
      const half = Math.asin(r / (edge + most)) + slack;
      angle += half;
      put(node, Math.cos(angle) * (edge + most), Math.sin(angle) * (edge + most));
      angle += half;
    }
    edge += most * 2;
    from = to;
    // Each ring starts at another angle, so their gaps don't line up.
    turn += 2.4;
  }
  return edge;
}

/**
 * BW-06-38: a big graph of trees, laid out at once: every node in the middle of its own branches,
 * the small ones nearest and the large ones round them. Forces would need minutes to untangle one
 * from a random start. The same graph always gives the same picture.
 */
export function rosettes(graph: Graph): Record<string, Point> {
  // Trees from the busiest node of each part, breadth first; a link that closes a loop is left out.
  const busiest = graph
    .nodes()
    .sort((a, b) => graph.degree(b) - graph.degree(a) || (a < b ? -1 : 1));
  const under = new Map<string, string[]>();
  const order: string[] = [];
  const roots: string[] = [];
  for (const root of busiest) {
    if (under.has(root)) continue;
    roots.push(root);
    under.set(root, []);
    for (let at = order.push(root) - 1; at < order.length; at++) {
      const node = order[at] as string;
      for (const next of graph.neighbors(node)) {
        if (under.has(next)) continue;
        under.set(next, []);
        under.get(node)?.push(next);
        order.push(next);
      }
    }
  }

  const discs = new Map<string, Disc>();
  const size = (node: string) => ({ node, r: (discs.get(node) as Disc).r });
  // From the tips inward: a node's disc is known once its branches' are.
  for (let at = order.length - 1; at >= 0; at--) {
    const node = order[at] as string;
    const inside = (under.get(node) as string[]).map(size).sort((a, b) => a.r - b.r);
    const disc: Disc = { r: OWN, x: 0, y: 0, branches: [] };
    const put = (branch: string, x: number, y: number) =>
      disc.branches.push({ node: branch, x, y });
    const last = inside.at(-1);
    const rest = inside.slice(0, -1).reduce((sum, { r }) => sum + r, 0);
    if (last && last.r > rest) {
      // One branch outweighs the others: it stands beside them, or a chain would double at each link.
      const edge = ring(inside.slice(0, -1), OWN, put);
      const angle = at * 2.4;
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      put(last.node, cos * (edge + last.r), sin * (edge + last.r));
      disc.r = edge + last.r;
      disc.x = -cos * last.r;
      disc.y = -sin * last.r;
    } else disc.r = ring(inside, OWN, put);
    disc.r += GAP;
    discs.set(node, disc);
  }

  // The largest part in the middle, the others round it.
  const positions: Record<string, Point> = {};
  const parts = roots.map(size).sort((a, b) => b.r - a.r);
  const place = (root: string, x: number, y: number) => {
    const waiting = [{ node: root, x, y }];
    for (let next = waiting.pop(); next; next = waiting.pop()) {
      const disc = discs.get(next.node) as Disc;
      const [nx, ny] = [next.x + disc.x, next.y + disc.y];
      positions[next.node] = { x: nx, y: ny };
      for (const branch of disc.branches) {
        waiting.push({ node: branch.node, x: nx + branch.x, y: ny + branch.y });
      }
    }
  };
  const [first, ...others] = parts;
  if (first) {
    place(first.node, 0, 0);
    ring(others, first.r, place);
  }
  return positions;
}
