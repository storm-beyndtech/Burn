import { bodiesOf, createForces } from "../../layout/forces";

export interface Place {
  x: number;
  y: number;
}

export interface PullLink {
  from: string;
  to: string;
  /** It ties a node to the hub it belongs to; any other link only leans. True when not given. */
  home?: boolean;
}

/** At most this many nodes move with a drag: all of a small case, or the nearest by links. */
export const PULL_MOST = 1_000;
/**
 * In a larger case a node tied to more than this stays, and holds what it has; dragged itself, it
 * brings its burst back round it in the shape it had. A burst across a bridge leans after it, and
 * what is a bridge further stays.
 */
export const HEAVY = 400;
/** How hard the forces act while the pointer moves, and what is left of that each step after. */
const HEAT = 0.6;
const COOL = 0.965;
const COLD = 0.02;
/** How much of the way to its place beside its parent a node of a carried burst goes in a step. */
const TRAIL = 0.45;
/** How far a burst across a bridge goes with the hub, of the way the hub went. */
const LEAN = 0.3;
/**
 * A link this many times longer than its burst's middling one, with at least this many nodes behind
 * it, is a bridge to another burst; with fewer it is one of its own twigs.
 */
const BRIDGE = 3;
const BEHIND = 60;
/** With fewer links than this a node says nothing about its burst's size. */
const FEW = 8;
/** Nearer its place than this, in layout units, it is there. */
const THERE = 0.02;
/** A standing node this near a carried one, in layout units, is in its way. */
const WAY = 3;
/** What a node keeps of its speed from step to step. */
const GLIDE = 0.62;
/** A node that has gone this far, in layout units, answers to the forces alone. */
const FREE = 6;
/** Settled once no node moves this far in a step, in layout units. */
const STILL = 0.02;
export const STEPS_MOST = 400;

export interface Pull {
  /** Every node that takes part and where it is now; the fixed ones too. More join as they are hit. */
  places: ReadonlyMap<string, Place>;
  /** The dragged nodes, which the pointer places, and the heavy ones, which stay. */
  fixed: ReadonlySet<string>;
  /** One step, with the held nodes where the pointer has them. False once all is still. */
  step: (at: (id: string) => Place | undefined) => boolean;
  /** Steps until all is still. */
  settle: (at: (id: string) => Place | undefined) => void;
}

/** The square of the plane a place is in, as one number. */
const square = (x: number, y: number) => Math.floor(x / WAY) * 1_000_003 + Math.floor(y / WAY);

/**
 * BW-06-47: what follows when the analyst drags nodes. The forces that laid the case out act again
 * on what is near: a burst trails its hub and opens round it, what stands in the way makes room, and
 * the picture settles into its new shape. It doesn't lean back to the old one. What the drag doesn't
 * reach stays exactly where it is. There is no chance in it, it runs only while something is
 * dragged or settling, and it changes places alone, never evidence.
 */
export function createPull(
  held: readonly string[],
  nodes: Iterable<string>,
  placeOf: (id: string) => Place | undefined,
  links: Iterable<PullLink>,
): Pull {
  const ids: string[] = [];
  const now: Place[] = [];
  const indexOf = new Map<string, number>();
  for (const id of nodes) {
    const at = placeOf(id);
    if (!at || indexOf.has(id)) continue;
    indexOf.set(id, ids.length);
    ids.push(id);
    now.push({ x: at.x, y: at.y });
  }
  const count = ids.length;
  const near: number[][] = ids.map(() => []);
  const ties: [number, number][] = [];
  const weak: [number, number][] = [];
  const seen = new Set<number>();
  for (const { from, to, home = true } of links) {
    const [a, b] = [indexOf.get(from), indexOf.get(to)];
    if (a === undefined || b === undefined || a === b) continue;
    const pair = Math.min(a, b) * count + Math.max(a, b);
    if (seen.has(pair)) continue;
    seen.add(pair);
    (home ? ties : weak).push([a, b]);
    if (!home) continue;
    near[a]?.push(b);
    near[b]?.push(a);
  }

  const x = Float64Array.from(now, (at) => at.x);
  const y = Float64Array.from(now, (at) => at.y);
  const [startX, startY] = [x.slice(), y.slice()];
  const { links: springs, ...bodies } = bodiesOf(count, ties, weak);
  // A link that is longer than its own length was given that room: it keeps it.
  for (let link = 0; link < springs.a.length; link++) {
    const [a, b] = [springs.a[link] as number, springs.b[link] as number];
    const long = Math.hypot((x[a] ?? 0) - (x[b] ?? 0), (y[a] ?? 0) - (y[b] ?? 0));
    springs.length[link] = Math.max(springs.length[link] ?? 0, long);
  }

  const places = new Map<string, Place>();
  const fixed = new Set<string>();
  const taking = new Uint8Array(count);
  const moving = new Int32Array(count);
  let movers = 0;
  const join = (node: number, stays: boolean) => {
    if (taking[node]) return;
    taking[node] = 1;
    const id = ids[node] as string;
    places.set(id, now[node] as Place);
    if (stays) fixed.add(id);
    else moving[movers++] = node;
  };
  const dragged: number[] = [];
  for (const id of held) {
    const node = indexOf.get(id);
    if (node === undefined || taking[node]) continue;
    dragged.push(node);
    join(node, true);
  }
  // In a small case all that is linked to the dragged nodes, however far; the rest once it is hit.
  const carried: { node: number; parent: number; x: number; y: number; go: number }[] = [];
  if (count - dragged.length <= PULL_MOST) {
    const linked = [...dragged];
    const beside: number[][] = near.map((others) => [...others]);
    for (const [a, b] of weak) {
      beside[a]?.push(b);
      beside[b]?.push(a);
    }
    for (const node of linked) {
      for (const other of beside[node] ?? []) {
        if (taking[other]) continue;
        join(other, false);
        linked.push(other);
      }
    }
  } else {
    const heavy = (node: number) => (near[node]?.length ?? 0) > HEAVY;
    const long = (a: number, b: number) =>
      Math.hypot((x[a] ?? 0) - (x[b] ?? 0), (y[a] ?? 0) - (y[b] ?? 0));
    const middling = (node: number) => {
      const lengths = (near[node] ?? []).map((other) => long(node, other)).sort((a, b) => a - b);
      return lengths[lengths.length >> 1] ?? 0;
    };
    // How many nodes hang behind each one, seen from the dragged hubs: counted from the ends inwards.
    const behind = new Int32Array(count).fill(1);
    const order = dragged.filter(heavy);
    const before = new Int32Array(count).fill(-1);
    const seenFrom = new Uint8Array(count);
    for (const node of dragged) seenFrom[node] = 1;
    for (const node of order) {
      for (const other of near[node] ?? []) {
        if (seenFrom[other]) continue;
        seenFrom[other] = 1;
        before[other] = node;
        order.push(other);
      }
    }
    for (let at = order.length - 1; at >= 0; at--) {
      const node = order[at] as number;
      const from = before[node] ?? -1;
      if (from >= 0) behind[from] = (behind[from] ?? 0) + (behind[node] ?? 0);
    }
    const burst = dragged.filter(heavy).map((node) => ({ node, size: middling(node), far: false }));
    for (const { node: parent, size, far } of burst) {
      for (const node of near[parent] ?? []) {
        if (taking[node]) continue;
        const bridge = (behind[node] ?? 0) >= BEHIND && long(parent, node) > size * BRIDGE;
        if (heavy(node) || (bridge && far)) {
          join(node, true);
          continue;
        }
        carried.push({
          node,
          parent,
          x: (x[node] ?? 0) - (x[parent] ?? 0),
          y: (y[node] ?? 0) - (y[parent] ?? 0),
          go: bridge ? LEAN : 1,
        });
        taking[node] = 1;
        places.set(ids[node] as string, now[node] as Place);
        const own = bridge && (near[node]?.length ?? 0) >= FEW;
        burst.push({ node, size: own ? middling(node) : size, far: far || bridge });
      }
    }
    const line = [...dragged];
    for (const node of line) {
      for (const other of near[node] ?? []) {
        if (movers >= PULL_MOST || taking[other]) continue;
        // A heavy node is the end of the line.
        join(other, heavy(other));
        if (!heavy(other)) line.push(other);
      }
    }
  }

  let hit: number[] = [];
  const forces = createForces({ x, y, ...bodies }, springs, 0, (node) => hit.push(node));
  const { vx, vy, hold } = forces;
  // Each node is held against the forces it feels where it stands, so nothing moves by itself.
  const holdX = new Float64Array(count);
  const holdY = new Float64Array(count);
  const steady = (nodes: Int32Array, size: number) => {
    if (size === 0) return;
    const [wasX, wasY] = [x.slice(), y.slice()];
    const [fast, fastY] = [vx.slice(), vy.slice()];
    vx.fill(0);
    vy.fill(0);
    forces.step(1, 1, nodes, size);
    for (let k = 0; k < size; k++) {
      const node = nodes[k] as number;
      holdX[node] = -(vx[node] ?? 0);
      holdY[node] = -(vy[node] ?? 0);
    }
    x.set(wasX);
    y.set(wasY);
    vx.set(fast);
    vy.set(fastY);
    hit = [];
  };
  steady(moving, movers);

  let heat = 0;
  const step: Pull["step"] = (at) => {
    let moved = 0;
    for (const node of dragged) {
      const next = at(ids[node] as string);
      if (!next) continue;
      moved = Math.max(moved, Math.abs(next.x - (x[node] ?? 0)), Math.abs(next.y - (y[node] ?? 0)));
      x[node] = next.x;
      y[node] = next.y;
      Object.assign(now[node] as Place, { x: next.x, y: next.y });
    }
    const resting = moved === 0;
    heat = resting ? heat * COOL : HEAT;
    // Parents come first, so a burst trails its hub branch by branch and closes round it again.
    const squares = new Set<number>();
    for (const { node, parent, x: dx, y: dy, go } of carried) {
      const [wasX, wasY] = [x[node] ?? 0, y[node] ?? 0];
      const wentX = (x[parent] ?? 0) - (startX[parent] ?? 0);
      const wentY = (y[parent] ?? 0) - (startY[parent] ?? 0);
      const toX = (startX[parent] ?? 0) + dx + wentX * go;
      const toY = (startY[parent] ?? 0) + dy + wentY * go;
      const left = Math.max(Math.abs(toX - wasX), Math.abs(toY - wasY));
      if (left === 0) continue;
      const share = left < THERE ? 1 : TRAIL;
      const place = now[node] as Place;
      place.x = wasX + (toX - wasX) * share;
      place.y = wasY + (toY - wasY) * share;
      x[node] = place.x;
      y[node] = place.y;
      moved = Math.max(moved, left);
      if (resting) squares.add(square(place.x, place.y));
    }
    // What a carried burst passes over stays; what it comes to rest on makes room.
    if (squares.size > 0) {
      for (let node = 0; node < count && movers < PULL_MOST; node++) {
        if (taking[node] || (near[node]?.length ?? 0) > HEAVY) continue;
        if (squares.has(square(x[node] ?? 0, y[node] ?? 0))) join(node, false);
      }
    }
    if (heat === 0) return false;
    if (movers === 0) return heat > COLD && moved > STILL;
    for (let k = 0; k < movers; k++) {
      const node = moving[k] as number;
      const gone = Math.hypot(
        (x[node] ?? 0) - (startX[node] ?? 0),
        (y[node] ?? 0) - (startY[node] ?? 0),
      );
      const share = Math.max(0, 1 - gone / FREE);
      hold.x[node] = (holdX[node] ?? 0) * share;
      hold.y[node] = (holdY[node] ?? 0) * share;
    }
    forces.step(heat, GLIDE, moving, movers);
    for (let k = 0; k < movers; k++) {
      const node = moving[k] as number;
      const place = now[node] as Place;
      moved = Math.max(moved, Math.abs(vx[node] ?? 0), Math.abs(vy[node] ?? 0));
      place.x = x[node] as number;
      place.y = y[node] as number;
    }
    // What was run into makes room from the next step on.
    for (const node of hit) {
      if (movers < PULL_MOST && (near[node]?.length ?? 0) <= HEAVY) join(node, false);
    }
    hit = [];
    return heat > COLD && moved > STILL;
  };

  return {
    places,
    fixed,
    step,
    settle: (at) => {
      for (let steps = 0; steps < STEPS_MOST && step(at); steps++);
    },
  };
}
