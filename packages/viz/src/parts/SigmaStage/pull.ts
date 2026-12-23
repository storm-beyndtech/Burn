export interface Place {
  x: number;
  y: number;
}

/** At most this many nodes follow a drag, the nearest by links first. */
export const PULL_MOST = 1_500;
/** A node with more links than this is too heavy to be pulled: it stays, and holds what it has. */
export const HEAVY = 400;
/** The share of a stretch a link takes back each step. */
const SPRING = 0.28;
/** How strongly a node leans back to where it stood, so a drag bends the picture and keeps it. */
const HOME = 0.012;
/** The same for what hangs from a dragged node alone, which goes where it goes. */
const HOME_BELOW = 0.0005;
/** What a node keeps of its speed from step to step. */
const GLIDE = 0.82;
/** A dragged node clears this many typical links round itself. */
const ROOM = 0.6;
/** More dragged nodes than this push nothing aside: they already move as a block. */
const PUSH_MOST = 50;
/** Settled once no node moves this share of a typical link in a step. */
const STILL = 0.002;
export const STEPS_MOST = 400;

export interface Pull {
  /** Every node that takes part and where it is now; the fixed ones too. */
  places: ReadonlyMap<string, Place>;
  /** The dragged nodes, which the pointer places, and the heavy ones, which stay. */
  fixed: ReadonlySet<string>;
  /** One step, with the held nodes where the pointer has them. False once all is still. */
  step: (at: (id: string) => Place | undefined) => boolean;
  /** Steps until all is still. */
  settle: (at: (id: string) => Place | undefined) => void;
}

/**
 * BW-06-41: what follows when the analyst drags nodes. Links are springs that keep the length and
 * the direction they had, so nothing moves until something is dragged, and a hub's burst follows it
 * as a burst. What is linked comes along, what stands in the way is pushed aside, and each node
 * leans back to where it stood, but for what hangs from the dragged one alone. It has no chance in it,
 * runs only while something is dragged or settling, and changes places alone, never evidence.
 */
export function createPull(
  held: readonly string[],
  placeOf: (id: string) => Place | undefined,
  links: Iterable<{ from: string; to: string }>,
): Pull {
  const near = new Map<string, Set<string>>();
  const join = (a: string, b: string) => {
    const set = near.get(a);
    if (set) set.add(b);
    else near.set(a, new Set([b]));
  };
  for (const { from, to } of links) {
    if (from === to) continue;
    join(from, to);
    join(to, from);
  }

  const places = new Map<string, Place>();
  const enter = (id: string) => {
    const at = placeOf(id);
    if (at && !places.has(id)) places.set(id, { x: at.x, y: at.y });
  };
  for (const id of held) enter(id);
  const dragged = places.size;
  const holding = new Set(places.keys());
  const linksOf = (id: string) => near.get(id)?.size ?? 0;
  // What is reached going only to ever less busy nodes hangs below the dragged ones.
  const below = new Set(holding);
  // Map iteration reaches what is added on the way: breadth first, by links.
  for (const id of places.keys()) {
    if (places.size - dragged >= PULL_MOST) break;
    // A heavy node is the end of the line.
    if (holding.has(id) && !below.has(id)) continue;
    for (const other of near.get(id) ?? []) {
      if (places.has(other) || places.size - dragged >= PULL_MOST) continue;
      enter(other);
      if (linksOf(other) > HEAVY) holding.add(other);
      else if (below.has(id) && linksOf(other) < linksOf(id)) below.add(other);
    }
  }
  // One that is also tied to something else doesn't hang from the dragged ones alone, nor does what
  // it holds on to.
  const tied = [...below].filter((id) => !holding.has(id));
  for (let id = tied.pop(); id !== undefined; id = tied.pop()) {
    const others = near.get(id) ?? new Set<string>();
    if (!below.has(id) || [...others].every((other) => below.has(other))) continue;
    below.delete(id);
    for (const other of others) if (below.has(other) && !holding.has(other)) tied.push(other);
  }

  const ids = [...places.keys()];
  const now = ids.map((id) => places.get(id) as Place);
  const home = now.map(({ x, y }) => ({ x, y }));
  const speed = now.map(() => ({ x: 0, y: 0 }));
  const fixed = ids.map((id) => holding.has(id));
  const indexOf = new Map(ids.map((id, at) => [id, at]));
  const degree = ids.map(linksOf);
  const lean = ids.map((id) => (below.has(id) ? HOME_BELOW : HOME));

  const springs: { a: number; b: number; x: number; y: number; pull: number; share: number }[] = [];
  ids.forEach((id, a) => {
    for (const other of near.get(id) ?? []) {
      const b = indexOf.get(other);
      if (b === undefined || b <= a || (fixed[a] && fixed[b])) continue;
      const [from, to] = [now[a] as Place, now[b] as Place];
      const [da, db] = [degree[a] as number, degree[b] as number];
      springs.push({
        a,
        b,
        x: to.x - from.x,
        y: to.y - from.y,
        pull: SPRING / Math.min(da, db),
        // The busier end moves less; a held end not at all.
        share: fixed[a] ? 1 : fixed[b] ? 0 : da / (da + db),
      });
    }
  });
  const lengths = springs.map(({ x, y }) => Math.hypot(x, y)).sort((a, b) => a - b);
  const typical = lengths[lengths.length >> 1] || 1;

  // A node that already stood close to a dragged one may stay that close.
  const pushers = dragged <= PUSH_MOST ? ids.slice(0, dragged).map((_, at) => at) : [];
  const clear = pushers.map((at) =>
    home.map(({ x, y }) => {
      const own = home[at] as Place;
      return Math.min(typical * ROOM, Math.hypot(x - own.x, y - own.y));
    }),
  );

  const step: Pull["step"] = (at) => {
    let moved = 0;
    ids.slice(0, dragged).forEach((id, i) => {
      const place = now[i] as Place;
      const next = at(id) ?? place;
      moved = Math.max(moved, Math.abs(next.x - place.x), Math.abs(next.y - place.y));
      place.x = next.x;
      place.y = next.y;
    });
    for (const { a, b, x, y, pull, share } of springs) {
      const [from, to] = [now[a] as Place, now[b] as Place];
      const [va, vb] = [speed[a] as Place, speed[b] as Place];
      const dx = (to.x + vb.x - from.x - va.x - x) * pull;
      const dy = (to.y + vb.y - from.y - va.y - y) * pull;
      vb.x -= dx * share;
      vb.y -= dy * share;
      va.x += dx * (1 - share);
      va.y += dy * (1 - share);
    }
    pushers.forEach((pusher, k) => {
      const from = now[pusher] as Place;
      const rooms = clear[k] as number[];
      for (let i = 0; i < ids.length; i++) {
        if (fixed[i]) continue;
        const place = now[i] as Place;
        const [dx, dy] = [place.x - from.x, place.y - from.y];
        const [long, room] = [Math.hypot(dx, dy), rooms[i] as number];
        if (long >= room || long === 0) continue;
        const push = ((room - long) / long) * 0.3;
        (speed[i] as Place).x += dx * push;
        (speed[i] as Place).y += dy * push;
      }
    });
    for (let i = 0; i < ids.length; i++) {
      if (fixed[i]) continue;
      const [place, v, stood] = [now[i] as Place, speed[i] as Place, home[i] as Place];
      v.x = (v.x + (stood.x - place.x) * (lean[i] as number)) * GLIDE;
      v.y = (v.y + (stood.y - place.y) * (lean[i] as number)) * GLIDE;
      place.x += v.x;
      place.y += v.y;
      moved = Math.max(moved, Math.abs(v.x), Math.abs(v.y));
    }
    return moved > typical * STILL;
  };

  return {
    places,
    fixed: holding,
    step,
    settle: (at) => {
      for (let count = 0; count < STEPS_MOST && step(at); count++);
    },
  };
}
