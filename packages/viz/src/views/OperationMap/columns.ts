import type { Job, JobKind } from "../../projections/jobs";

/**
 * BW-06-27: where wallets stand on the case map (ADR-044), after the replay's layout (rugburn-client
 * `workstation-view.ts` at `33d4a49`). The replay read its columns off KYLIE's hand-written roles;
 * here they come from the links, so any case has them.
 *
 * - **A column is steps.** A wallet stands one column right of the wallet that first funded it, by
 *   the date on record. Links of one moment, or of one day with no time, go in the order money can.
 *   One that paid out before anything on record reached it already had money: it
 *   stands at the start, or beside the wallets it paid when they stand further on, so a crowd that
 *   joins late is drawn where it joins.
 * - **A block is a wallet, or a crowd.** Wallets in one column with one job and one first funder are
 *   a crowd from CROWD of them up. A column too tall to read makes crowds by job alone.
 * - **Rows cross little.** Blocks are ordered by the replay's barycentre sweeps and swaps, then each
 *   stands as level with the blocks it deals with as its neighbours allow.
 *
 * A case can say where its wallets stand instead, stage by stage (ADR-046). Then a column is a stage,
 * each wallet is a mark of its own, and one with no stage waits in the tray under the map.
 *
 * It is computed, not simulated: the same links give the same map, in whatever order they come.
 * Where a wallet stands is presentation, never evidence (09-visualization).
 */
export interface FundsLink {
  from: string;
  to: string;
  /** Its first dated flow, in milliseconds since the epoch; null when none is dated. */
  first: number | null;
}

export type Point = { x: number; y: number };
export type Places = Readonly<Record<string, Point>>;

export interface Block {
  id: string;
  /** Steps from money already in the case; null for wallets with no funds on record. */
  column: number | null;
  job: JobKind;
  members: readonly string[];
  /** Drawn as one capsule when the map is zoomed out. */
  crowd: boolean;
}

export interface CaseLayout {
  blocks: readonly Block[];
  places: Places;
  /** The wallet that first funded each, where one did. */
  funderOf: ReadonlyMap<string, string>;
}

/** This many alike make a crowd. */
export const CROWD = 6;
/** A column taller than this, in world units, groups its wallets by job alone. */
const TALL_COLUMN = 1_400;
/** World units between a lone wallet and the next: room for a label. */
const ROW = 50;
/** World units between a crowd's wallets, and between blocks. */
const PITCH = 14;
const BLOCK_GAP = 46;
/** A crowd's column is this tall before it takes a second one. */
const CROWD_ROWS = 12;
/** The space between columns, stretched toward a panel's shape within these. */
const COLUMN_LEAST = 190;
const COLUMN_MOST = 760;
/** A case that gives its columns has few of them, and crowds stand one by one: they spread further. */
const STAGED_MOST = 1_400;
const ASPECT = 2.4;
const SWEEPS = 6;
const SWAP_PASSES = 12;
const LEVEL_PASSES = 8;

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The column each wallet stands in, where the case says. */
export type Stages = ReadonlyMap<string, number>;

/** Each wallet's column and first funder. */
function stepsOf(ids: readonly string[], links: readonly FundsLink[]) {
  const known = new Set(ids);
  const real = links.filter(({ from, to }) => from !== to && known.has(from) && known.has(to));
  const column = new Map<string, number>();
  const funderOf = new Map<string, string>();
  const fund = (from: string, to: string) => {
    if (!column.has(from)) column.set(from, 0);
    if (column.has(to)) return false;
    column.set(to, (column.get(from) as number) + 1);
    funderOf.set(to, from);
    return true;
  };
  const dated = real
    .filter((link) => link.first !== null)
    .sort(
      (a, b) =>
        (a.first as number) - (b.first as number) || byText(a.from, b.from) || byText(a.to, b.to),
    );
  // What has no date, and what waits on it, goes by links alone.
  const loose = real.filter((link) => link.first === null);
  /** Wallets paid at no known time: whether they had money before they paid isn't known either. */
  const waiting = new Set(loose.map((link) => link.to));
  /**
   * The links of one moment, or of one day that is all the case gives. Which came first isn't
   * known, so they go as money can: a wallet they pay is placed before what it paid in turn.
   */
  const follow = (links: readonly FundsLink[]) => {
    const paid = new Set(links.map((link) => link.to));
    let left = links;
    while (left.length > 0) {
      const next = left.filter(({ from, to }) => {
        if (!column.has(from) && (paid.has(from) || waiting.has(from))) return true;
        fund(from, to);
        return false;
      });
      if (next.length < left.length) {
        left = next;
        continue;
      }
      const held = left.filter(({ from }) => waiting.has(from));
      for (const link of held) {
        loose.push(link);
        waiting.add(link.to);
      }
      left = left.filter((link) => !held.includes(link));
      // A ring: money went round, and it has to start somewhere.
      if (held.length === 0) {
        const [{ from, to }, ...others] = left as [FundsLink, ...FundsLink[]];
        fund(from, to);
        left = others;
      }
    }
  };
  for (let start = 0; start < dated.length; ) {
    let end = start + 1;
    while (end < dated.length && dated[end]?.first === dated[start]?.first) end++;
    follow(dated.slice(start, end));
    start = end;
  }

  // Outward from what is placed and from wallets nothing funded, then from the first of any ring
  // that is left.
  const undated = new Map<string, string[]>();
  const funded = new Set<string>();
  for (const { from, to } of loose) {
    funded.add(to);
    const list = undated.get(from);
    if (list) list.push(to);
    else undated.set(from, [to]);
  }
  for (const list of undated.values()) list.sort(byText);
  const starts = [...undated.keys()].sort(byText);
  const spread = (queue: string[]) => {
    for (let at = 0; at < queue.length; at++) {
      const from = queue[at] as string;
      for (const to of undated.get(from) ?? []) if (fund(from, to)) queue.push(to);
    }
  };
  spread(starts.filter((id) => column.has(id) || !funded.has(id)));
  for (const id of starts) if (!column.has(id)) spread([id]);

  // Money that joins late stands beside where it joins.
  const receives = new Set(real.map((link) => link.to));
  const nearest = new Map<string, number>();
  for (const { from, to } of real) {
    if (receives.has(from)) continue;
    const at = column.get(to) as number;
    nearest.set(from, Math.min(nearest.get(from) ?? Number.POSITIVE_INFINITY, at));
  }
  for (const [id, at] of nearest) column.set(id, Math.max(0, at - 1));
  return { column, funderOf, real };
}

/** Lone wallets and crowds, column by column. */
function blocksOf(
  ids: readonly string[],
  jobs: ReadonlyMap<string, Job>,
  column: ReadonlyMap<string, number>,
  funderOf: ReadonlyMap<string, string>,
  real: readonly FundsLink[],
  staged: boolean,
): Block[] {
  // A wallet nothing funded is alike another that first paid the same wallet.
  const firstPaid = new Map<string, FundsLink>();
  for (const link of real) {
    const now = firstPaid.get(link.from);
    const sooner =
      !now ||
      (link.first ?? Number.POSITIVE_INFINITY) < (now.first ?? Number.POSITIVE_INFINITY) ||
      (link.first === now.first && byText(link.to, now.to) < 0);
    if (sooner) firstPaid.set(link.from, link);
  }
  const jobAt = (id: string) => jobs.get(id)?.kind ?? "unknown";
  const kin = (id: string) => funderOf.get(id) ?? `>${firstPaid.get(id)?.to ?? ""}`;
  const columns = new Map<number | null, string[]>();
  for (const id of [...ids].sort(byText)) {
    const at = column.get(id) ?? null;
    const list = columns.get(at);
    if (list) list.push(id);
    else columns.set(at, [id]);
  }
  const blocks: Block[] = [];
  for (const [at, members] of columns) {
    const group = (keyOf: (id: string) => string) => {
      const groups = new Map<string, string[]>();
      for (const id of members) {
        const key = keyOf(id);
        const list = groups.get(key);
        if (list) list.push(id);
        else groups.set(key, [id]);
      }
      return [...groups.values()];
    };
    const tall = (groups: string[][]) =>
      groups.reduce(
        (sum, { length }) =>
          sum + (length < CROWD ? length * ROW : (crowdShape(length).rows - 1) * PITCH + BLOCK_GAP),
        0,
      );
    let groups = at === null ? [members] : group((id) => `${jobAt(id)} ${kin(id)}`);
    if (at !== null && tall(groups) > TALL_COLUMN) groups = group(jobAt);
    for (const list of groups) {
      const crowd = list.length >= CROWD && !staged;
      for (const each of crowd ? [list] : list.map((id) => [id])) {
        blocks.push({
          id: crowd ? `crowd:${at ?? "none"}:${each[0]}` : (each[0] as string),
          column: at,
          job: jobAt(each[0] as string),
          members: each,
          crowd,
        });
      }
    }
  }
  return blocks;
}

/** A crowd's rows and columns: one column up to CROWD_ROWS, then about twice as tall as wide. */
function crowdShape(count: number, tray = false) {
  const rows = tray
    ? Math.min(4, count)
    : Math.min(count, Math.max(CROWD_ROWS, Math.ceil(Math.sqrt(count * 2))));
  return { rows, across: Math.ceil(count / rows) };
}
const heightOf = (block: Block) =>
  block.crowd ? (crowdShape(block.members.length).rows - 1) * PITCH : 0;
/** From the middle of one block to the middle of the next below it. */
const apart = (a: Block, b: Block) =>
  heightOf(a) / 2 + heightOf(b) / 2 + (a.crowd || b.crowd ? BLOCK_GAP : ROW);

/**
 * Rows for blocks in a set order, as near `wanted` as the room each needs allows: the least total
 * squared distance (pool adjacent violators).
 */
function settle(blocks: readonly Block[], wanted: readonly number[]): number[] {
  const offsets = [0];
  for (let at = 1; at < blocks.length; at++) {
    offsets.push((offsets[at - 1] as number) + apart(blocks[at - 1] as Block, blocks[at] as Block));
  }
  const pools: { sum: number; count: number }[] = [];
  wanted.forEach((want, at) => {
    pools.push({ sum: want - (offsets[at] as number), count: 1 });
    for (;;) {
      const last = pools[pools.length - 1];
      const before = pools[pools.length - 2];
      if (!last || !before || before.sum / before.count <= last.sum / last.count) break;
      before.sum += last.sum;
      before.count += last.count;
      pools.pop();
    }
  });
  const rows: number[] = [];
  for (const { sum, count } of pools) {
    for (let each = 0; each < count; each++) {
      rows.push(sum / count + (offsets[rows.length] as number));
    }
  }
  return rows;
}

/** Sums taken in another order differ in their last digits; the layout doesn't keep them. */
const tidy = (value: number) => Math.round(value * 100) / 100;

/** Lays the whole case out, by the stages the case gives when it gives any. */
export function layoutCase(
  ids: readonly string[],
  links: readonly FundsLink[],
  jobs: ReadonlyMap<string, Job>,
  stages?: Stages,
): CaseLayout {
  const { column: steps, funderOf, real } = stepsOf(ids, links);
  const staged = stages !== undefined && stages.size > 0;
  const column = staged ? stages : steps;
  const blocks = blocksOf(ids, jobs, column, funderOf, real, staged);
  const blockOf = new Map<string, number>();
  blocks.forEach((block, at) => {
    for (const id of block.members) blockOf.set(id, at);
  });

  // The blocks each block deals with, and how many links they share.
  const near = blocks.map(() => new Map<number, number>());
  const firstAt = blocks.map(() => Number.POSITIVE_INFINITY);
  for (const { from, to, first } of real) {
    const a = blockOf.get(from) as number;
    const b = blockOf.get(to) as number;
    for (const at of [a, b]) {
      firstAt[at] = Math.min(firstAt[at] as number, first ?? Number.POSITIVE_INFINITY);
    }
    if (a === b) continue;
    near[a]?.set(b, (near[a]?.get(b) ?? 0) + 1);
    near[b]?.set(a, (near[b]?.get(a) ?? 0) + 1);
  }

  const columns: number[][] = [];
  blocks.forEach((block, at) => {
    if (block.column === null) return;
    columns[block.column] ??= [];
    columns[block.column]?.push(at);
  });
  for (let at = 0; at < columns.length; at++) columns[at] ??= [];
  const idOf = (at: number) => (blocks[at] as Block).id;
  const soonest = (a: number, b: number) => {
    const [x, y] = [firstAt[a] as number, firstAt[b] as number];
    return (x === y ? 0 : x - y) || byText(idOf(a), idOf(b));
  };
  const row = new Float64Array(blocks.length);
  const number = (list: number[]) =>
    list.forEach((at, place) => {
      row[at] = place - (list.length - 1) / 2;
    });
  for (const list of columns) number(list.sort(soonest));

  /** The mean row of the blocks this one deals with, those on `side` first; its own with none. */
  const level = (at: number, side: -1 | 0 | 1) => {
    const own = (blocks[at] as Block).column as number;
    let sum = 0;
    let weight = 0;
    for (const [other, shared] of near[at] ?? []) {
      const there = (blocks[other] as Block).column;
      // A wallet in the tray has no row to be level with.
      if (there === null || there === own || (side !== 0 && Math.sign(there - own) !== side))
        continue;
      const pull = Math.sqrt(shared);
      sum += (row[other] as number) * pull;
      weight += pull;
    }
    return weight > 0 ? sum / weight : (row[at] as number);
  };
  const sweep = (list: number[], side: -1 | 1) => {
    const want = new Map(list.map((at) => [at, level(at, side)]));
    list.sort((a, b) => (want.get(a) as number) - (want.get(b) as number) || soonest(a, b));
    number(list);
  };
  for (let pass = 0; pass < SWEEPS; pass++) {
    for (const list of columns) sweep(list, -1);
    for (const list of [...columns].reverse()) sweep(list, 1);
  }
  for (const list of columns) sweep(list, -1);

  // Then swaps: trade two neighbours in a column while it uncrosses their links.
  const crossings = (upper: number, lower: number) => {
    let count = 0;
    for (const [a, many] of near[upper] ?? []) {
      for (const [b, others] of near[lower] ?? []) {
        if ((blocks[a] as Block).column !== (blocks[b] as Block).column) continue;
        if ((row[a] as number) > (row[b] as number)) count += many * others;
      }
    }
    return count;
  };
  for (let pass = 0, better = true; pass < SWAP_PASSES && better; pass++) {
    better = false;
    for (const list of columns) {
      for (let at = 0; at + 1 < list.length; at++) {
        const [upper, lower] = [list[at] as number, list[at + 1] as number];
        if (crossings(upper, lower) <= crossings(lower, upper)) continue;
        list[at] = lower;
        list[at + 1] = upper;
        number(list);
        better = true;
      }
    }
  }

  // Rows in world units: stacked, then each drawn level with what it deals with.
  const stack = (list: number[], wanted: (at: number) => number) => {
    const rows = settle(
      list.map((at) => blocks[at] as Block),
      list.map(wanted),
    );
    list.forEach((at, place) => {
      row[at] = rows[place] as number;
    });
  };
  for (const list of columns) stack(list, () => 0);
  for (let pass = 0; pass < LEVEL_PASSES; pass++) {
    const side = pass % 2 === 0 ? -1 : 1;
    for (const list of side < 0 ? columns : [...columns].reverse()) {
      const want = new Map(list.map((at) => [at, level(at, pass < LEVEL_PASSES - 2 ? side : 0)]));
      stack(list, (at) => want.get(at) as number);
    }
  }

  // Columns in world units: each as wide as its widest crowd, spread toward a panel's shape.
  let top = Number.POSITIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  const widths = columns.map((list) => {
    let width = 0;
    for (const at of list) {
      const block = blocks[at] as Block;
      const half = heightOf(block) / 2;
      top = Math.min(top, (row[at] as number) - half);
      bottom = Math.max(bottom, (row[at] as number) + half);
      if (block.crowd) {
        width = Math.max(width, (crowdShape(block.members.length).across - 1) * PITCH);
      }
    }
    return width;
  });
  const filled = widths.reduce((sum, width) => sum + width, 0);
  const wide = ((bottom - top) * ASPECT - filled) / Math.max(1, columns.length - 1);
  const space = Math.min(
    staged ? STAGED_MOST : COLUMN_MOST,
    Math.max(COLUMN_LEAST, Number.isFinite(wide) ? wide : 0),
  );
  const places: Record<string, Point> = {};
  const put = (block: Block, middleX: number, middleY: number, tray = false) => {
    const { rows, across } = block.crowd
      ? crowdShape(block.members.length, tray)
      : { rows: 1, across: 1 };
    block.members.forEach((id, at) => {
      places[id] = {
        x: tidy(middleX + (Math.floor(at / rows) - (across - 1) / 2) * PITCH),
        y: tidy(middleY + ((at % rows) - (rows - 1) / 2) * PITCH),
      };
    });
  };
  let x = 0;
  columns.forEach((list, at) => {
    const width = widths[at] as number;
    for (const each of list) put(blocks[each] as Block, x + width / 2, row[each] as number);
    x += width + space;
  });

  // Wallets with no funds on record wait in a tray under the map.
  let trayX = 0;
  const trayY = (Number.isFinite(bottom) ? bottom : 0) + BLOCK_GAP * 3;
  for (const block of blocks) {
    if (block.column !== null) continue;
    const width = block.crowd ? (crowdShape(block.members.length, true).across - 1) * PITCH : 0;
    put(block, trayX + width / 2, trayY, true);
    trayX += width + ROW * 2;
  }
  return { blocks, places, funderOf };
}

/**
 * The layout with every wallet in `kept` left where it is (09-visualization, Spatial continuity).
 * A new one takes the place it would have had beside its first funder, or the nearest free place
 * under that. With nothing kept, it is the layout as computed.
 */
export function placeCase(layout: CaseLayout, kept: Places): Places {
  const ids = Object.keys(layout.places);
  if (!ids.some((id) => kept[id])) return layout.places;
  const places: Record<string, Point> = {};
  const taken = new Set<string>();
  const cell = ({ x, y }: Point) => `${Math.round(x / PITCH)} ${Math.round(y / PITCH)}`;
  const missing: string[] = [];
  for (const id of ids) {
    const place = kept[id];
    if (!place) missing.push(id);
    else {
      places[id] = place;
      taken.add(cell(place));
    }
  }
  // Funders first, so a new chain hangs together.
  const depth = (id: string) => (layout.places[id] as Point).x;
  missing.sort((a, b) => depth(a) - depth(b) || byText(a, b));
  for (const id of missing) {
    const fresh = layout.places[id] as Point;
    const funder = layout.funderOf.get(id);
    const from = funder === undefined ? undefined : places[funder];
    const was = funder === undefined ? undefined : layout.places[funder];
    const place =
      from && was
        ? { x: from.x + fresh.x - was.x, y: from.y + fresh.y - was.y }
        : { x: fresh.x, y: fresh.y };
    while (taken.has(cell(place))) place.y += PITCH;
    taken.add(cell(place));
    places[id] = place;
  }
  return places;
}
