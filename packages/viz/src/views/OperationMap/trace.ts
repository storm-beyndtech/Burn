import type { Focus } from "./renderer";
import type { MapEdge, Scene } from "./scene";

/**
 * BW-06-28: what a selection lights, after the replay's trace (rugburn-client `case-workstation.tsx`
 * at `33d4a49`): where a wallet's money came from, and where it went on to.
 *
 * The replay followed every link both ways. Here the dates count: money can't leave a wallet before
 * it arrived, so the trail onward takes only links with a flow at or after the money's arrival, and
 * the trail back only those at or before it left. A link with no date is followed, since nothing
 * rules it out, and a flow known only by its day may have been at any moment of it. It says money could
 * have run this way, not that the same money did.
 */
export interface Trail extends Focus {
  /** Wallets it leads back to, and on to. */
  back: number;
  on: number;
  /** Too many links to mean anything: the focus holds the wallet's own links only. */
  tooMany: boolean;
}

/** A trail over more links than this lights most of the case, which says nothing. */
export const TRAIL_LINKS = 2_000;

/** The earliest moment from `now` on that one of the link's flows can have been. */
function firstFrom({ times, days }: MapEdge, now: number): number | undefined {
  let earliest = times.find((time) => time >= now);
  for (const [first, last] of days ?? []) {
    if (last >= now) earliest = Math.min(earliest ?? last, Math.max(first, now));
  }
  return earliest;
}

/** The latest moment up to `now` that one of the link's flows can have been. */
function lastBy({ times, days }: MapEdge, now: number): number | undefined {
  let latest: number | undefined;
  for (let at = times.length - 1; at >= 0 && latest === undefined; at--) {
    if ((times[at] as number) <= now) latest = times[at];
  }
  for (const [first, last] of days ?? []) {
    if (first <= now) latest = Math.max(latest ?? first, Math.min(last, now));
  }
  return latest;
}

type Walk = { nodes: Set<string>; edges: Set<string> };

/** Follows funds from `start`, onward or back, in the order the dates allow; null past the limit. */
function walk(scene: Scene, start: string, onward: boolean): Walk | null {
  // The best moment to be at each wallet: the earliest going on, the latest going back.
  const at = new Map<string, number>([
    [start, onward ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY],
  ]);
  const edges = new Set<string>();
  const queue = [start];
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    const now = at.get(next) as number;
    for (const edge of scene.edgesOf.get(next) ?? []) {
      if (edge.layer !== "funds" || (onward ? edge.from : edge.to) !== next) continue;
      const far = onward ? edge.to : edge.from;
      let moment: number | undefined = now;
      if (edge.times.length > 0 || edge.days) {
        moment = onward ? firstFrom(edge, now) : lastBy(edge, now);
        if (moment === undefined) continue;
      }
      edges.add(edge.id);
      if (edges.size > TRAIL_LINKS) return null;
      const seen = at.get(far);
      if (seen !== undefined && (onward ? seen <= moment : seen >= moment)) continue;
      at.set(far, moment);
      queue.push(far);
    }
  }
  return { nodes: new Set(at.keys()), edges };
}

/** A wallet's own links on the layers shown, and who is at their other ends. */
export function nearby(
  scene: Scene,
  ids: Iterable<string>,
  shown: (edge: MapEdge) => boolean,
): Focus {
  const nodes = new Set<string>();
  const edges = new Set<string>();
  for (const id of ids) {
    if (!scene.node.has(id)) continue;
    nodes.add(id);
    for (const edge of scene.edgesOf.get(id) ?? []) {
      if (!shown(edge)) continue;
      edges.add(edge.id);
      nodes.add(edge.from);
      nodes.add(edge.to);
    }
  }
  return { nodes, edges };
}

/** One wallet's trail, both ways, with its own links on the layers shown. */
export function trailOf(scene: Scene, id: string, shown: (edge: MapEdge) => boolean): Trail {
  const own = nearby(scene, [id], shown);
  const back = walk(scene, id, false);
  const on = back && walk(scene, id, true);
  if (!back || !on) return { ...own, back: 0, on: 0, tooMany: true };
  return {
    nodes: new Set([...own.nodes, ...back.nodes, ...on.nodes]),
    edges: new Set([...own.edges, ...back.edges, ...on.edges]),
    back: back.nodes.size - 1,
    on: on.nodes.size - 1,
    tooMany: false,
  };
}
