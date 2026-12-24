// biome-ignore-all lint/style/noNonNullAssertion: every index here is inside its array, and a check for each would be most of the work
/**
 * BW-06-45: the graph's one set of forces. The layout worker runs them until a case is at rest, and
 * a drag runs them again on what is near it, so what the analyst pulls on settles by the same rules
 * that placed it. Every node pushes the others away, links are springs, and no two dots overlap. There is no
 * chance in it: the same start gives the same places.
 */
export interface Links {
  a: Int32Array;
  b: Int32Array;
  /** The length each link would have with nothing else about. */
  length: Float64Array;
  /** The share of a stretch it takes back in a step. */
  pull: Float64Array;
  /** The share of that which moves its `b` end: the busier end moves less. */
  share: Float64Array;
}

export interface Bodies {
  x: Float64Array;
  y: Float64Array;
  /** Half the room a node takes. */
  radius: Float64Array;
  /** How hard it pushes the others away. */
  charge: Float64Array;
}

/** Room round a node with nothing hanging from it, in layout units: a layout's scale. */
const ROOM = 1.1;
const LENGTH = 3;
const CHARGE = 1.2;
/** How much harder a hub pushes, by the square root of what hangs from it. */
const CROWD = 1;
const HOME_PULL = 0.9;
/** A link that isn't a node's home link only leans: it brings related parts near each other. */
const WEAK_PULL = 0.05;
/** A square this much smaller than its distance counts as one body. */
const FAR = 1;
const DEEP = 48;
/** A push fades past this distance, so a cluster opens round and isn't blown flat by the others. */
const REACH = 90;
/** Past this distance it is nothing, and isn't worked out. */
const NOTHING = REACH * 4;

/** The forces' view of some nodes: `home` ties each to the hub it belongs to, `weak` are the rest. */
export function bodiesOf(
  count: number,
  home: readonly (readonly [number, number])[],
  weak: readonly (readonly [number, number])[],
): { radius: Float64Array; charge: Float64Array; links: Links } {
  const ties = new Float64Array(count);
  const leans = new Float64Array(count);
  for (const [a, b] of home) {
    ties[a]!++;
    ties[b]!++;
  }
  for (const [a, b] of weak) {
    leans[a]!++;
    leans[b]!++;
  }
  // What hangs from a node: all it is tied to but the hub it hangs from itself.
  const under = ties.map((tied) => Math.max(0, tied - 1));
  const radius = under.map((held) => ROOM + 0.35 * Math.sqrt(held));
  const charge = under.map((held) => CHARGE * (1 + CROWD * Math.sqrt(held)));
  const size = home.length + weak.length;
  const links: Links = {
    a: new Int32Array(size),
    b: new Int32Array(size),
    length: new Float64Array(size),
    pull: new Float64Array(size),
    share: new Float64Array(size),
  };
  const add = (at: number, a: number, b: number, length: number, pull: number) => {
    links.a[at] = a;
    links.b[at] = b;
    links.length[at] = length;
    links.pull[at] = pull;
    links.share[at] = (ties[a]! + 1) / (ties[a]! + ties[b]! + 2);
  };
  home.forEach(([a, b], at) => {
    const [less, more] = under[a]! < under[b]! ? [under[a]!, under[b]!] : [under[b]!, under[a]!];
    // Two hubs stand further apart, so the burst round each has room.
    const bursts = less > 0 ? 1.2 * (Math.sqrt(less) + Math.sqrt(more)) : 0;
    const pull = HOME_PULL / Math.min(ties[a]!, ties[b]!);
    add(at, a, b, LENGTH + radius[a]! + radius[b]! + bursts, pull);
  });
  weak.forEach(([a, b], at) => {
    add(home.length + at, a, b, LENGTH * 4, WEAK_PULL / Math.max(leans[a]!, leans[b]!));
  });
  return { radius, charge, links };
}

export interface Forces {
  /** How far each node went in the last step. */
  readonly vx: Float64Array;
  readonly vy: Float64Array;
  /** A steady push on each node beside the others', which a drag sets to hold still what is at rest. */
  readonly hold: { x: Float64Array; y: Float64Array };
  /** Moves the nodes of `moving` one step; the others stand and still push. */
  step(alpha: number, glide: number, moving: Int32Array, count: number): void;
}

/** `onTouch` hears of each standing node that a moving one runs into. */
export function createForces(
  bodies: Bodies,
  links: Links,
  gravity: number,
  onTouch?: (node: number) => void,
): Forces {
  const { x, y, radius, charge } = bodies;
  const n = x.length;
  const vx = new Float64Array(n);
  const vy = new Float64Array(n);
  const hold = { x: new Float64Array(n), y: new Float64Array(n) };

  // A quadtree in flat arrays: each cell's middle and weight, its four parts, or its one body.
  let room = 2 * n + 64;
  let parts = new Int32Array(room * 4);
  let body = new Int32Array(room);
  let cx = new Float64Array(room);
  let cy = new Float64Array(room);
  let weight = new Float64Array(room);
  let cells = 0;
  let side = 1;
  const cell = () => {
    if (cells === room) {
      room *= 2;
      const [p, o, u, v, w] = [parts, body, cx, cy, weight];
      parts = new Int32Array(room * 4);
      body = new Int32Array(room);
      cx = new Float64Array(room);
      cy = new Float64Array(room);
      weight = new Float64Array(room);
      parts.set(p);
      body.set(o);
      cx.set(u);
      cy.set(v);
      weight.set(w);
    }
    parts.fill(-1, cells * 4, cells * 4 + 4);
    body[cells] = -1;
    cx[cells] = 0;
    cy[cells] = 0;
    weight[cells] = 0;
    return cells++;
  };
  const weigh = (at: number, i: number) => {
    cx[at]! += x[i]! * charge[i]!;
    cy[at]! += y[i]! * charge[i]!;
    weight[at]! += charge[i]!;
  };
  const build = () => {
    let [x0, y0, x1, y1] = [x[0]!, y[0]!, x[0]!, y[0]!];
    for (let i = 1; i < n; i++) {
      if (x[i]! < x0) x0 = x[i]!;
      else if (x[i]! > x1) x1 = x[i]!;
      if (y[i]! < y0) y0 = y[i]!;
      else if (y[i]! > y1) y1 = y[i]!;
    }
    side = Math.max(x1 - x0, y1 - y0) + 1;
    cells = 0;
    cell();
    for (let i = 0; i < n; i++) {
      let at = 0;
      let [left, top, half] = [x0, y0, side / 2];
      weigh(0, i);
      for (let deep = 0; deep < DEEP; deep++) {
        const held = body[at]!;
        if (held >= 0) {
          // Two bodies in one cell: the one that was here goes a level down.
          body[at] = -1;
          const part = (x[held]! >= left + half ? 1 : 0) | (y[held]! >= top + half ? 2 : 0);
          const down = cell();
          parts[at * 4 + part] = down;
          body[down] = held;
          weigh(down, held);
        }
        const part = (x[i]! >= left + half ? 1 : 0) | (y[i]! >= top + half ? 2 : 0);
        let down = parts[at * 4 + part]!;
        if (down < 0) {
          down = cell();
          parts[at * 4 + part] = down;
          body[down] = i;
          weigh(down, i);
          break;
        }
        weigh(down, i);
        at = down;
        if (part & 1) left += half;
        if (part & 2) top += half;
        half /= 2;
      }
    }
    for (let at = 0; at < cells; at++) {
      cx[at]! /= weight[at]!;
      cy[at]! /= weight[at]!;
    }
  };

  const waiting = new Int32Array(DEEP * 4 + 4);
  const sizes = new Float64Array(DEEP * 4 + 4);
  /** Every other body's push on one node. */
  const push = (i: number, alpha: number) => {
    const [px, py] = [x[i]!, y[i]!];
    let [fx, fy, top] = [0, 0, 1];
    waiting[0] = 0;
    sizes[0] = side;
    while (top > 0) {
      const at = waiting[--top]!;
      const size = sizes[top]!;
      if (body[at] === i) continue;
      const dx = px - cx[at]!;
      const dy = py - cy[at]!;
      const apart = dx * dx + dy * dy;
      if (apart > (NOTHING + size) * (NOTHING + size)) continue;
      if (body[at]! < 0 && size * size > FAR * apart) {
        for (let part = at * 4; part < at * 4 + 4; part++) {
          if (parts[part]! < 0) continue;
          waiting[top] = parts[part]!;
          sizes[top++] = size / 2;
        }
        continue;
      }
      const force = weight[at]! / (Math.max(1, apart) * (1 + apart / (REACH * REACH)));
      fx += dx * force;
      fy += dy * force;
    }
    vx[i]! += (fx - px * gravity + hold.x[i]!) * alpha;
    vy[i]! += (fy - py * gravity + hold.y[i]!) * alpha;
  };

  // Bodies by square, each square a chain through `next`: overlaps are only ever next door.
  const SQUARE = ROOM * 2;
  const buckets = 1 << Math.ceil(Math.log2(n + 1));
  const first = new Int32Array(buckets);
  const next = new Int32Array(n);
  const bucket = (column: number, row: number) =>
    (Math.imul(column, 73856093) ^ Math.imul(row, 19349663)) & (buckets - 1);
  const part = (moves: Uint8Array, moving: Int32Array, count: number) => {
    first.fill(-1);
    for (let i = 0; i < n; i++) {
      const at = bucket(Math.floor(x[i]! / SQUARE), Math.floor(y[i]! / SQUARE));
      next[i] = first[at]!;
      first[at] = i;
    }
    for (let k = 0; k < count; k++) {
      const i = moving[k]!;
      const own = radius[i]!;
      // The larger of two looks for the smaller, so a leaf never searches a hub's distance.
      const reach = Math.ceil((own * 2) / SQUARE);
      const [column, row] = [Math.floor(x[i]! / SQUARE), Math.floor(y[i]! / SQUARE)];
      for (let c = column - reach; c <= column + reach; c++) {
        for (let r = row - reach; r <= row + reach; r++) {
          for (let j = first[bucket(c, r)]!; j >= 0; j = next[j]!) {
            const other = radius[j]!;
            if (j === i || other > own || (other === own && j > i && moves[j])) continue;
            const dx = x[j]! + vx[j]! - x[i]! - vx[i]!;
            const dy = y[j]! + vy[j]! - y[i]! - vy[i]!;
            const least = own + other;
            const apart = dx * dx + dy * dy;
            if (apart >= least * least || apart === 0) continue;
            const long = Math.sqrt(apart);
            const over = ((least - long) / long) * 0.5;
            if (!moves[j]) onTouch?.(j);
            const heavy = moves[j] ? (own * own) / (own * own + other * other) : 0;
            if (moves[j]) {
              vx[j]! += dx * over * heavy;
              vy[j]! += dy * over * heavy;
            }
            vx[i]! -= dx * over * (1 - heavy);
            vy[i]! -= dy * over * (1 - heavy);
          }
        }
      }
    }
  };

  const moves = new Uint8Array(n);
  let steps = 0;
  return {
    vx,
    vy,
    hold,
    step(alpha, glide, moving, count) {
      if (n === 0) return;
      moves.fill(0);
      for (let k = 0; k < count; k++) moves[moving[k]!] = 1;
      // A drag moves a few nodes a little each step: the squares of the step before still do.
      if (count === n || steps++ % 2 === 0) build();
      for (let k = 0; k < count; k++) push(moving[k]!, alpha);
      const { a, b, length, pull, share } = links;
      for (let at = 0; at < a.length; at++) {
        const [from, to] = [a[at]!, b[at]!];
        if (!moves[from] && !moves[to]) continue;
        const dx = x[to]! + vx[to]! - x[from]! - vx[from]!;
        const dy = y[to]! + vy[to]! - y[from]! - vy[from]!;
        const long = Math.sqrt(dx * dx + dy * dy) || 1e-6;
        const back = ((long - length[at]!) / long) * pull[at]! * alpha;
        const other = moves[to] ? (moves[from] ? share[at]! : 1) : 0;
        if (moves[to]) {
          vx[to]! -= dx * back * other;
          vy[to]! -= dy * back * other;
        }
        if (moves[from]) {
          vx[from]! += dx * back * (1 - other);
          vy[from]! += dy * back * (1 - other);
        }
      }
      part(moves, moving, count);
      for (let k = 0; k < count; k++) {
        const i = moving[k]!;
        vx[i]! *= glide;
        vy[i]! *= glide;
        x[i]! += vx[i]!;
        y[i]! += vy[i]!;
      }
    },
  };
}
