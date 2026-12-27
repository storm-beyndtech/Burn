import type { Standing } from "@burn/case-model";
import type { SigmaSkin } from "@burn/themes";
import { JOB_LABEL, type JobKind } from "../../projections/jobs";
import { FLOATS_A_LINE, type LinkCanvas, type LinkRun, line, loop } from "./links";
import type { MapEdge, OperationLayer, Ribbon, Scene, SceneGroup, SceneNode } from "./scene";

/**
 * BW-06-28: the case map's renderer, ported from the replay's (rugburn-client `map-renderer.ts` at
 * `33d4a49`, ADR-044). Pure: the view owns the state; this draws it and answers hit tests.
 *
 * Two levels of detail, cross-faded by zoom:
 * - close up, every wallet, and each link when the case has few enough to tell apart;
 * - further out, a crowd is one capsule and the links between two blocks one ribbon, sized by how
 *   many it carries. A lone wallet stays a mark in both.
 * Comets and rings ride whichever is showing, so a replay reads the same zoomed in or out.
 */
export interface Camera {
  x: number;
  y: number;
  /** Screen pixels a world unit. */
  k: number;
}

/** Something the clock just crossed: a comet along a link, or a ring round a wallet it reached. */
export interface Spark {
  kind: "edge" | "ring";
  id: string;
  start: number;
  /** Playing: it burns. A step or a scrub: one calm dot. */
  flame: boolean;
}

export interface Focus {
  nodes: ReadonlySet<string>;
  edges: ReadonlySet<string>;
}

export interface MapState {
  camera: Camera;
  layers: Readonly<Record<OperationLayer, boolean>>;
  /** What is lit; the rest goes quiet. Null when nothing is picked out. */
  focus: Focus | null;
  selected: ReadonlySet<string>;
  hovered: string | null;
  hoveredGroup: string | null;
  /** The clock; null is the end of the case. */
  cursor: number | null;
  /** The links each ribbon carries inside the shared time window, when there is one. */
  window: WindowView | null;
  /** Links with dots running along them: the path just picked out (`drawFlow`). */
  flow: readonly MapEdge[];
  /** How far those dots have run, in world units. */
  travel: number;
  sparks: Spark[];
  now: number;
}

/** What the shared time window leaves: the links with a flow in it, and each ribbon's share. */
export interface WindowView {
  edges: ReadonlySet<string>;
  /** Per ribbon, its shown links' first moments, sorted; a ribbon with none left is absent. */
  firsts: ReadonlyMap<string, Float64Array>;
}

/** Past this many funds links, single lines are mush at any zoom: only what is in focus has them. */
export const SINGLE_LINKS = 3_000;
const SPARK_MS = 650;
const QUIET_MS = 1_100;
const RING_MS = 760;
/** World units between the dots of a lit path. */
const FLOW_GAP = 150;
/**
 * On screen they stay at least this far apart, in pixels: from afar every other one goes out. Close
 * up, where a gap would be wider than the panel, one more comes in between instead.
 */
const FLOW_ROOM = 56;
/** How fast they run at most, in pixels a millisecond: a zoom in spreads the map, not their pace. */
const FLOW_SPEED = 0.07;
/** A late frame moves them no further than one of this long: they fall behind, and never jump. */
const FLOW_LATE = 34;
/** How far they run in so many milliseconds at a zoom, in world units: from afar, with the map. */
export const flowStep = (ms: number, k: number) =>
  (Math.min(FLOW_LATE, Math.max(0, ms)) * FLOW_SPEED) / Math.max(1, k);
/** How strong the dots are on a path of a few links, and on one of hundreds, where they add up. */
const FLOW_INK = [0.85, 0.65] as const;
const FLOW_MANY = [12, 240] as const;
const flowInk = (paths: number) => {
  const [few, many] = FLOW_MANY;
  const share = Math.min(1, Math.max(0, Math.log(paths / few) / Math.log(many / few)));
  return FLOW_INK[0] + (FLOW_INK[1] - FLOW_INK[0]) * share;
};

/**
 * A picked path, its dots, and the rim of the map's own ground around each, in pixels. A dot is
 * wider than its line and stands clear of the ember on every side: one inside the line was too
 * small to see, and one as wide as it looked off its middle (BW-06-56, BW-06-57).
 */
const LIT_WIDTH = 2.5;
const DOT = 2;
const RIM = 1;
/** A dot smaller than this, in pixels, isn't there. */
const DOT_LEAST = 0.4;

/**
 * Room between the dots, wherever their lines run together: one that comes up to another shrinks,
 * and is gone before they touch, so a bundle carries dots and never a bar of them (BW-06-57).
 */
function flowRoom(r: number, rim: number) {
  const reach = 2 * r + rim;
  const cells = new Map<string, Point[]>();
  /** How big a dot may be here, given those before it. */
  return ({ x, y }: Point, least: number): number => {
    const column = Math.floor(x / reach);
    const row = Math.floor(y / reach);
    let near = reach;
    for (let i = column - 1; i <= column + 1; i += 1) {
      for (let j = row - 1; j <= row + 1; j += 1) {
        for (const other of cells.get(`${i} ${j}`) ?? []) {
          near = Math.min(near, Math.hypot(other.x - x, other.y - y));
        }
      }
    }
    const size = near - r - rim;
    if (size < least) return 0;
    const cell = `${column} ${row}`;
    const list = cells.get(cell);
    if (list) list.push({ x, y });
    else cells.set(cell, [{ x, y }]);
    return size;
  };
}

/** How strongly a lit path is drawn. */
const LIT = 0.95;
const FUTURE_NODE = 0.07;
const FUTURE_LINK = 0.035;
/** Half a capsule's width, in pixels. */
const CAPSULE = 4.5;
const LAYERS: readonly OperationLayer[] = ["dust", "cosigner", "signer", "payer", "funds"];
/** Bait, not money: a neutral, dotted thread that the ember never colours (ADR-046). */
const DUST_DASH: readonly number[] = [1, 5];

/** How much of what is behind a name its plate hides: nearly all, so the map still reads as one. */
const PLATE = 0.88;

/** A panel shorter than this has no room for the heads of the columns. */
export const SHORT = 320;
/** A column's head keeps this far from the panel's edge. */
const HEAD_EDGE = 8;

/** Labels longer than this end in an ellipsis on the canvas; the tooltip has the rest. */
const LABEL_CHARS = 22;
const shortLabel = (label: string) =>
  label.length > LABEL_CHARS ? `${label.slice(0, LABEL_CHARS - 1).trimEnd()}…` : label;

/** How many lone wallets, and how many crowds, have a name on a map seen whole. */
export const NAMES_FAR = 7;
/** How many lone wallets have a name at a zoom, busiest first: all of them once there is room. */
export const namesAt = (k: number) =>
  k >= 0.7
    ? Number.POSITIVE_INFINITY
    : k < 0.3
      ? NAMES_FAR
      : Math.round(NAMES_FAR * (k / 0.3) ** 2.5);

/** 0 is all detail, 1 all bundles: they take over once rows sit closer than about 7px (`k` 0.36). */
export function bundleMix(k: number): number {
  const s = Math.min(1, Math.max(0, (0.36 - k) / 0.1));
  return s * s * (3 - 2 * s);
}
/** From this zoom on, a crowd's wallets are drawn one by one. */
export const DETAIL_K = 0.4;

/** What a crowd says of itself: `24 wallets · pass on`. */
const CROWD_VERB: Record<JobKind, string> = {
  "money-in": "bring money in",
  "pays-out": "pay out",
  "passes-on": "pass on",
  collects: "collect",
  "end-of-trail": "end of the trail",
  unknown: "no single job",
};
export const crowdLabel = (group: SceneGroup) =>
  `${group.nodes.length} wallets · ${CROWD_VERB[group.job]}`;

/** A name with little room round it: `Kraken hot wallet 7` is `Kraken ho…`; an address is short already. */
const BRIEF_CHARS = 10;
const briefLabel = (label: string) =>
  label.length > BRIEF_CHARS ? `${label.slice(0, BRIEF_CHARS - 1).trimEnd()}…` : label;
/** How much of the space between two columns a name may take. */
const ROOM = 0.8;
/** From more funds ribbons than this, only the main ones are drawn in full. */
const RIBBONS_PLAIN = 160;
/** With this much between its columns, in pixels, a dense case's ribbons have their full width. */
const RIBBON_GAP = 160;
/** The space between the nearest two columns, on screen. */
const gapOf = ({ columns }: Scene, k: number) =>
  columns.reduce((least, { x }, at) => {
    const before = columns[at - 1];
    return before ? Math.min(least, Math.abs(x - before.x) * k) : least;
  }, Number.POSITIVE_INFINITY);

/** How many of `firsts` (sorted) the clock has reached. */
function reached(firsts: Float64Array, cursor: number | null): number {
  if (cursor === null) return firsts.length;
  let low = 0;
  let high = firsts.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((firsts[middle] as number) <= cursor) low = middle + 1;
    else high = middle;
  }
  return low;
}
const ahead = (first: number | null, cursor: number | null) =>
  cursor !== null && first !== null && first > cursor;

type Point = { x: number; y: number };
/**
 * Where a link bends, the x both its control points share: the replay's, level at both ends and
 * turning halfway. Between two wallets in one column it bows out to the right, so it isn't drawn
 * through what stands between.
 */
function bendOf(a: Point, b: Point): number {
  const middle = (a.x + b.x) / 2;
  if (Math.abs(a.x - b.x) > 30) return middle;
  return middle + Math.min(140, 24 + Math.abs(a.y - b.y) * 0.35);
}
function along(a: Point, b: Point, s: number): Point {
  const bend = bendOf(a, b);
  const u = 1 - s;
  return {
    x: u * u * u * a.x + 3 * u * u * s * bend + 3 * u * s * s * bend + s * s * s * b.x,
    y: u * u * u * a.y + 3 * u * u * s * a.y + 3 * u * s * s * b.y + s * s * s * b.y,
  };
}

/** Whether a link is in the view, padded, for culling. */
function inView(camera: Camera, width: number, height: number) {
  const ink = 1 / camera.k;
  const x0 = (-camera.x - 160) * ink;
  const y0 = (-camera.y - 160) * ink;
  const x1 = (width - camera.x + 160) * ink;
  const y1 = (height - camera.y + 160) * ink;
  return (a: Point, b: Point) =>
    Math.max(a.x, b.x) >= x0 &&
    Math.min(a.x, b.x) <= x1 &&
    Math.max(a.y, b.y) >= y0 &&
    Math.min(a.y, b.y) <= y1;
}

/** The least a wallet is drawn at, in pixels: from afar, one that deals with many still stands out. */
const leastOf = (node: SceneNode) =>
  node.group.crowd ? 1.8 : Math.min(8, 1.6 + 1.1 * Math.log2(1 + node.partners));
/** A wallet's radius in world units. */
const radiusOf = (node: SceneNode, ink: number) => Math.max(node.r, leastOf(node) * ink);

/**
 * Where a wallet is drawn: a crowd's slide out of their capsule as it opens, so no line starts from
 * a wallet that isn't there yet.
 */
export const standsAt = (node: SceneNode, mix: number): Point =>
  mix > 0 && node.group.crowd ? { x: node.x + (node.group.x - node.x) * mix, y: node.y } : node;

/** What is under a point of the screen: a wallet, or a capsule when crowds are drawn as one. */
export function hitTest(
  scene: Scene,
  camera: Camera,
  sx: number,
  sy: number,
): { node: SceneNode | null; group: SceneGroup | null } {
  const x = (sx - camera.x) / camera.k;
  const y = (sy - camera.y) / camera.k;
  const mix = bundleMix(camera.k);
  const bundled = mix > 0.5;
  let best: SceneNode | null = null;
  let least = Number.POSITIVE_INFINITY;
  for (const node of scene.nodes) {
    if (bundled && node.group.crowd) continue;
    const reach = radiusOf(node, 1 / camera.k) + 5 / camera.k;
    const at = standsAt(node, mix);
    const distance = (at.x - x) ** 2 + (at.y - y) ** 2;
    if (distance <= reach * reach && distance < least) {
      best = node;
      least = distance;
    }
  }
  if (best || !bundled) return { node: best, group: null };
  const pad = 7 / camera.k;
  const group = scene.groups.find(
    (each) => each.crowd && Math.abs(x - each.x) <= pad && y >= each.y0 - pad && y <= each.y1 + pad,
  );
  return { node: null, group: group ?? null };
}

/** Links by look: a frame costs a stroke a look, however many links. */
function looks() {
  const all = new Map<string, LinkRun>();
  return {
    runs: () => all.values(),
    /** The lines in one look, to add to. */
    lines(colour: string, alpha: number, width: number, dash: readonly number[] = []) {
      const key = `${colour}|${alpha}|${width}|${dash.join()}`;
      let look = all.get(key);
      if (!look) {
        look = { colour, alpha, width, dash, lines: [] };
        all.set(key, look);
      }
      return look.lines;
    },
  };
}

/** 09-visualization: solid observed, dashed derived, dotted hypothesis. In CSS pixels. */
const TIER_DASH: Record<Standing, readonly number[]> = {
  observed: [],
  reported: [3, 4],
  derived: [5, 4],
  hypothesis: [1, 4],
};

/** What names no transaction keeps its colour, fainter than what does (ADR-031). */
const REPORTED_FAINTER = 0.8;
const strength = (tier: Standing | null) => (tier === "reported" ? REPORTED_FAINTER : 1);

/**
 * A comet's dot drawn once, in one colour at one pixel ratio, to be stamped where each comet is:
 * hundreds of arcs in a path took the GPU 100ms a frame to fill (BW-06-25). Null where the page
 * can't draw off screen.
 */
function dotSprite(radius: number, alpha: number, colour: string, ratio: number) {
  const sprite = document.createElement("canvas");
  const side = Math.ceil((radius * 2 + 2) * ratio);
  sprite.width = side;
  sprite.height = side;
  const context = sprite.getContext("2d");
  if (!context) return null;
  context.fillStyle = colour;
  context.globalAlpha = alpha;
  context.beginPath();
  context.arc(side / 2, side / 2, radius * ratio, 0, Math.PI * 2);
  context.fill();
  return sprite;
}
/** Between two hex colours, `t` of the way from the first. */
const between = (a: string, b: string, t: number) => {
  const [from, to] = [a, b].map((hex) => Number.parseInt(hex.slice(1), 16)) as [number, number];
  const mixed = [16, 8, 0].map((bits) => {
    const one = (from >> bits) & 255;
    return Math.round(one + (((to >> bits) & 255) - one) * t);
  });
  return `rgb(${mixed.join(" ")})`;
};
/** A comet is a quick trail of dots, each smaller and fainter: at this speed the eye smears them. */
const COMET = [0, 1, 2, 3, 4].map((dot) => ({
  lag: dot * 0.035,
  radius: 2.2 - dot * 0.35,
  alpha: 1 - dot * 0.19,
  /** How far its colour is from the hot tip to the ember. */
  cool: Math.min(1, dot / 2),
}));
/** Dots a frame stamps for comets at most: past it their trails are shorter, never fewer comets. */
const COMET_DOTS = 600;
const CALM = { lag: 0, radius: 1.5, alpha: 0.7, cool: 1 };
type Dot = typeof CALM;
const sprites = { key: "", dots: new Map<Dot, HTMLCanvasElement | null>() };
/**
 * A crowd's wallets, likewise: a dot a wallet, by colour and size. Sizes go in steps of 2%, too
 * small to see, so a zoom reuses them instead of drawing new ones every frame.
 */
const crowdDots = new Map<string, HTMLCanvasElement | null>();
const CROWD_DOTS = 256;
const stepped = (r: number) => 2 ** (Math.round(Math.log2(r) * 32) / 32);

const words = (count: number) =>
  count === 0 ? "start" : count === 1 ? "1 step" : `${count} steps`;

/** Draws one frame. Returns whether something is still moving. */
export function drawMap(
  context: CanvasRenderingContext2D,
  ratio: number,
  scene: Scene,
  state: MapState,
  skin: SigmaSkin,
  links: LinkCanvas | null = null,
): boolean {
  const { camera, layers, focus, cursor, window: brushed, now } = state;
  const width = context.canvas.width / ratio;
  const height = context.canvas.height / ratio;
  const ink = 1 / camera.k;
  const world = () =>
    context.setTransform(
      ratio * camera.k,
      0,
      0,
      ratio * camera.k,
      ratio * camera.x,
      ratio * camera.y,
    );
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalAlpha = 1;
  context.clearRect(0, 0, context.canvas.width, context.canvas.height);
  world();
  context.lineCap = "round";
  context.lineJoin = "round";

  const visible = inView(camera, width, height);

  const mix = bundleMix(camera.k);
  const detail = 1 - mix;
  const bundled = mix > 0.5;
  const single = scene.funds <= SINGLE_LINKS;
  /** Dashes are costly over many links, and unreadable from afar: there the colour says the tier. */
  const dashes = camera.k >= 0.5;
  const isLit = (id: string) => focus?.edges.has(id) ?? false;
  const inWindow = (id: string) => brushed === null || brushed.edges.has(id);
  const jobColour = (job: JobKind) => (job === "unknown" ? skin.node.rest : skin.job[job]);
  /** Observed money is the ember, whoever sent it; a weaker tier keeps its own colour. */
  const colourOf = (layer: OperationLayer, tier: Standing | null) =>
    layer === "dust"
      ? skin.node.rest
      : layer !== "funds"
        ? skin.role[layer]
        : tier === null || tier === "observed" || tier === "reported"
          ? skin.edge.active
          : skin.tier[tier];
  const curve = (lines: number[], a: Point, b: Point) =>
    line(lines, a.x, a.y, b.x, b.y, bendOf(a, b));
  /** Every link of the frame, in the order they are drawn. */
  const runs: LinkRun[] = [];
  /** On the 2D canvas, where there is no WebGL (`links.ts`). */
  const stroke = () => {
    for (const look of runs) {
      const path = new Path2D();
      for (let from = 0; from < look.lines.length; from += FLOATS_A_LINE) {
        const [ax = 0, ay = 0, bx = 0, by = 0, bend = 0, radius = 0] = look.lines.slice(
          from,
          from + FLOATS_A_LINE,
        );
        path.moveTo(ax + radius, ay);
        if (radius > 0) path.arc(ax, ay, radius, 0, Math.PI * 2);
        else path.bezierCurveTo(bend, ay, bend, by, bx, by);
      }
      context.globalAlpha = look.alpha;
      context.strokeStyle = look.colour;
      context.lineWidth = look.width * ink;
      context.setLineDash(look.dash.map((each) => each * ink));
      // A wide ribbon ends flat against its crowd; only dots need the round end.
      context.lineCap = look.dash.length > 0 ? "round" : "butt";
      context.stroke(path);
    }
    context.setLineDash([]);
  };
  const heads = new Map<string, { path: Path2D; colour: string; alpha: number }>();
  /**
   * An arrowhead where a link lands. Money reads left to right, so only a link that runs back, or
   * one in focus, needs to say which way it went.
   */
  const headsOf = (colour: string, alpha: number) => {
    const key = `${colour}|${alpha}`;
    let each = heads.get(key);
    if (!each) {
      each = { path: new Path2D(), colour, alpha };
      heads.set(key, each);
    }
    return each.path;
  };
  const head = (path: Path2D, a: Point, b: Point, gap: number) => {
    const from = Math.sign(bendOf(a, b) - b.x) || -1;
    const tip = b.x + from * gap;
    const size = 6 * ink;
    // A fill closes it.
    path.moveTo(tip, b.y);
    path.lineTo(tip + from * size, b.y - size * 0.55);
    path.lineTo(tip + from * size, b.y + size * 0.55);
  };

  // ── Ribbons: every link zoomed out; the quiet layers, and a dense case's funds, at any zoom ──
  const faintRibbons = looks();
  const ribbons = looks();
  const litRibbons = looks();
  // Past so many, all of them at full strength are one block of orange: the main ways stand out,
  // and the rest are threads behind them. All get thinner as the columns draw together.
  const tangled = scene.ribbonsBy.funds.length > RIBBONS_PLAIN;
  const thin = tangled ? Math.min(1, Math.max(0.3, gapOf(scene, camera.k) / RIBBON_GAP)) : 1;
  for (const layer of LAYERS) {
    if (!layers[layer]) continue;
    const role = layer !== "funds";
    // Single lines take over from funds ribbons close up.
    const fade = !role && single ? mix : 1;
    if (fade <= 0.01) continue;
    for (const ribbon of scene.ribbonsBy[layer]) {
      if (!visible(ribbon.a, ribbon.b)) continue;
      const firsts = brushed ? brushed.firsts.get(ribbon.id) : ribbon.firsts;
      if (!firsts || firsts.length === 0) continue;
      const many = reached(firsts, cursor);
      const lit = bundled && focus !== null && litRibbon(ribbon, focus);
      const colour = colourOf(layer, ribbon.tier);
      const thread = tangled && !role && !lit && !ribbon.main;
      const alpha =
        strength(ribbon.tier) *
        (many === 0
          ? FUTURE_LINK * 1.7
          : lit
            ? LIT
            : focus
              ? 0.1
              : role
                ? 0.35
                : thread
                  ? 0.1
                  : 0.42);
      // Its width says how many links it carries so far, in half-pixel steps so looks are shared.
      const count = Math.sqrt(many || firsts.length);
      const wide = role ? Math.min(6, 0.75 + count * 0.6) : Math.min(18, 0.75 + count * 1.25);
      // Each width is a pass over the whole canvas: a dense case has whole pixels only.
      const plain = thread
        ? 1
        : tangled && !role
          ? Math.max(1, Math.round(wide * thin))
          : Math.round(wide * 2) / 2;
      const width = lit ? Math.max(LIT_WIDTH, plain) : plain;
      const [on = 0, off = 0] = layer === "dust" ? DUST_DASH : TIER_DASH[ribbon.tier ?? "observed"];
      // A dash's round ends reach half the ribbon's width: a wide one needs a wider gap to show.
      const gap = ribbon.tier === "reported" ? off + width : off;
      // From afar a case of reported transfers would be all gaps: there it is only fainter.
      const far = bundled && ribbon.tier !== "reported";
      const dash = on > 0 && (dashes || far) ? [on, gap] : [];
      const set = lit ? litRibbons : thread ? faintRibbons : ribbons;
      curve(set.lines(colour, alpha * fade, width, dash), ribbon.a, ribbon.b);
      const back = ribbon.b.x - ribbon.a.x <= 30;
      if (!role && many > 0 && (lit || (back && !focus && dashes))) {
        const path = headsOf(colour, alpha * fade);
        head(path, ribbon.a, ribbon.b, endGap(ribbon.to, bundled, ink));
      }
    }
  }
  runs.push(...faintRibbons.runs(), ...ribbons.runs(), ...litRibbons.runs());

  // ── Single links ─────────────────────────────────────────────────────
  /** Draws links, lit or not. Their looks are few, so each is worked out once a frame. */
  const drawLinks = (lit: boolean) => {
    const set = looks();
    type Look = { colour: string; alpha: number; lines: number[]; heads: Path2D | null };
    const known = new Map<OperationLayer, Map<Standing | null, Look>>();
    const knownLate = new Map<OperationLayer, Map<Standing | null, Look>>();
    const lookOf = ({ layer, tier }: MapEdge, late: boolean): Look => {
      const layers = late ? knownLate : known;
      let tiers = layers.get(layer);
      if (!tiers) {
        tiers = new Map();
        layers.set(layer, tiers);
      }
      let look = tiers.get(tier);
      if (!look) {
        const colour = colourOf(layer, tier);
        const alpha =
          strength(tier) *
          (late ? FUTURE_LINK : lit ? LIT : focus ? 0.1 : 0.45) *
          (lit ? 1 : detail);
        const wide = lit && !late ? LIT_WIDTH : 1.25;
        const dash = layer === "dust" ? DUST_DASH : dashes ? TIER_DASH[tier ?? "observed"] : [];
        const lines = set.lines(colour, alpha, wide, dash);
        look = { colour, alpha, lines, heads: null };
        tiers.set(tier, look);
      }
      return look;
    };
    const add = (edge: MapEdge) => {
      const from = scene.node.get(edge.from);
      const to = scene.node.get(edge.to);
      if (!from || !to || !visible(from, to) || !inWindow(edge.id)) return;
      const a = standsAt(from, mix);
      const b = standsAt(to, mix);
      const late = ahead(edge.first, cursor);
      const look = lookOf(edge, late);
      if (from === to) {
        // A wallet that paid itself: a loop above it.
        const r = radiusOf(from, ink);
        loop(look.lines, a.x, a.y - r * 1.7, r * 0.9);
        return;
      }
      curve(look.lines, a, b);
      if (edge.layer === "funds" && !late && (lit || (b.x - a.x <= 30 && !focus && dashes))) {
        look.heads ??= headsOf(look.colour, look.alpha);
        head(look.heads, a, b, radiusOf(to, ink) + 2 * ink);
      }
    };
    return { add, runs: set.runs };
  };
  if (single && layers.funds && detail > 0.01) {
    const rest = drawLinks(false);
    for (const edge of scene.edges) {
      if (edge.layer === "funds" && !isLit(edge.id)) rest.add(edge);
    }
    runs.push(...rest.runs());
  }
  if (focus && !bundled) {
    const lit = drawLinks(true);
    for (const id of focus.edges) {
      const edge = scene.edge.get(id);
      if (edge && layers[edge.layer]) lit.add(edge);
    }
    runs.push(...lit.runs());
  }
  if (links?.ready) links.draw(runs, camera, ratio, context.canvas.width, context.canvas.height);
  else stroke();
  for (const { path, colour, alpha } of heads.values()) {
    context.globalAlpha = alpha;
    context.fillStyle = colour;
    context.fill(path);
  }

  // ── Capsules: a crowd as one mark ────────────────────────────────────
  if (mix > 0.01) {
    const half = CAPSULE * ink;
    for (const group of scene.groups) {
      if (!group.crowd || !visible({ x: group.x, y: group.y0 }, { x: group.x, y: group.y1 }))
        continue;
      const hot =
        state.hoveredGroup === group.id ||
        (state.hovered !== null && scene.node.get(state.hovered)?.group === group);
      const lit = focus !== null && group.nodes.some((node) => focus.nodes.has(node.id));
      const chosen = group.nodes.some((node) => state.selected.has(node.id));
      context.globalAlpha =
        mix * (ahead(group.first, cursor) ? FUTURE_NODE : focus && !lit ? 0.2 : 1);
      context.beginPath();
      context.roundRect(
        group.x - half,
        group.y0 - half,
        half * 2,
        group.y1 - group.y0 + half * 2,
        half,
      );
      const shown = context.globalAlpha;
      context.fillStyle = skin.background;
      context.fill();
      context.fillStyle = chosen ? skin.label.color : jobColour(group.job);
      context.globalAlpha = shown * (chosen ? 1 : 0.35);
      context.fill();
      context.globalAlpha = shown;
      context.strokeStyle = hot || lit || chosen ? skin.label.color : jobColour(group.job);
      context.lineWidth = (hot ? 2 : 1) * ink;
      context.stroke();
    }
  }

  // ── Wallets: a mark for the job a lone one does; a crowd's are dots ──
  if (crowdDots.size > CROWD_DOTS) crowdDots.clear();
  const crowds: { node: SceneNode; fill: string; alpha: number }[] = [];
  const marks = new Map<
    string,
    { path: Path2D; fill: string; line: string; width: number; dash: boolean; alpha: number }
  >();
  for (const node of scene.nodes) {
    const { crowd } = node.group;
    const fade = crowd ? detail : 1;
    if (fade <= 0.01 || !visible(node, node)) continue;
    const r = radiusOf(node, ink);
    const alpha =
      (ahead(node.first, cursor) ? FUTURE_NODE : focus && !focus.nodes.has(node.id) ? 0.16 : 1) *
      fade;
    let fill = skin.background;
    let line = skin.node.rest;
    let wide = 1.5;
    let dash = false;
    if (state.selected.has(node.id)) {
      fill = skin.label.color;
      line = skin.label.color;
    } else if (crowd) {
      crowds.push({ node, fill: jobColour(node.job.kind), alpha });
      continue;
    } else if (node.job.kind === "unknown") dash = true;
    else {
      fill = jobColour(node.job.kind);
      line = fill;
    }
    // Under about 6px an outline is mush: a solid mark in its colour instead.
    if (r * camera.k < 6) {
      if (fill === skin.background) fill = line;
      wide = 0;
    }
    const key = `${fill}|${line}|${wide}|${dash}|${alpha}`;
    let mark = marks.get(key);
    if (!mark) {
      mark = { path: new Path2D(), fill, line, width: wide, dash, alpha };
      marks.set(key, mark);
    }
    if (!crowd && node.job.kind === "collects")
      mark.path.rect(node.x - r, node.y - r, r * 2, r * 2);
    else {
      mark.path.moveTo(node.x + r, node.y);
      mark.path.arc(node.x, node.y, r, 0, Math.PI * 2);
    }
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  let dots = { r: 0, of: new Map<string, HTMLCanvasElement | null>() };
  for (const { node, fill, alpha } of crowds) {
    const at = standsAt(node, mix);
    const r = Math.max(node.r * camera.k, leastOf(node));
    if (r !== dots.r) dots = { r, of: new Map() };
    let sprite = dots.of.get(fill);
    if (sprite === undefined) {
      const key = `${fill} ${stepped(r)} ${ratio}`;
      sprite = crowdDots.get(key) ?? dotSprite(stepped(r), 1, fill, ratio);
      crowdDots.set(key, sprite);
      dots.of.set(fill, sprite);
    }
    if (!sprite) continue;
    const side = sprite.width / ratio;
    context.globalAlpha = alpha;
    context.drawImage(
      sprite,
      at.x * camera.k + camera.x - side / 2,
      at.y * camera.k + camera.y - side / 2,
      side,
      side,
    );
  }
  world();
  for (const mark of marks.values()) {
    // The canvas's colour first, so no link shows through a faded or hollow mark.
    if (mark.alpha >= 0.16) {
      context.globalAlpha = 1;
      context.fillStyle = skin.background;
      context.fill(mark.path);
    }
    context.globalAlpha = mark.alpha;
    context.fillStyle = mark.fill;
    context.fill(mark.path);
    if (mark.width === 0) continue;
    context.strokeStyle = mark.line;
    context.lineWidth = mark.width * ink;
    context.setLineDash(mark.dash ? [3 * ink, 3 * ink] : []);
    context.stroke(mark.path);
  }
  context.setLineDash([]);
  const ringed = [...state.selected].map((id) => [id, skin.label.color] as const);
  if (state.hovered) ringed.push([state.hovered, skin.label.color]);
  for (const [id, colour] of ringed) {
    const node = scene.node.get(id);
    if (!node || !visible(node, node)) continue;
    const at = standsAt(node, mix);
    context.globalAlpha = 1;
    context.strokeStyle = colour;
    context.lineWidth = 2 * ink;
    context.beginPath();
    context.arc(at.x, at.y, radiusOf(node, ink) + 3.5 * ink, 0, Math.PI * 2);
    context.stroke();
  }

  // ── Motion ───────────────────────────────────────────────────────────
  const key = `${skin.edge.active} ${skin.edge.tip} ${ratio}`;
  if (sprites.key !== key) {
    sprites.key = key;
    sprites.dots.clear();
  }
  /** The comets of this frame: the link each rides and how far along it is. */
  const comets: { pair: readonly [Point, Point]; s: number; flame: boolean }[] = [];
  // Comets keep to what is drawn: a case too dense for single lines sends them down its ribbons.
  const riding = bundled || !single;
  const rings = [0, 1, 2, 3].map(() => new Path2D());
  let ringing = false;
  // Comets whose heads would land within a few pixels of each other are one comet, and so are those
  // that set off together along one ribbon.
  const taken = new Set<string>();
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.globalAlpha = 1;
  state.sparks = state.sparks.filter((spark) => {
    // One made during a frame can start a moment after that frame's timestamp.
    const age = Math.max(0, now - spark.start);
    const beat = Math.round(spark.start / 90);
    if (spark.kind === "ring") {
      const node = scene.node.get(spark.id);
      if (!node || age > RING_MS) return false;
      if (!visible(node, node)) return true;
      const capsule = bundled && node.group.crowd;
      if (capsule) {
        const ride = `${node.group.id}@${beat}`;
        if (taken.has(ride)) return true;
        taken.add(ride);
      }
      const s = age / RING_MS;
      const at = capsule ? node.group : standsAt(node, mix);
      const r = (capsule ? 3 * ink : radiusOf(node, ink)) + 14 * s * ink;
      const path = rings[Math.min(3, Math.floor(s * 4))] as Path2D;
      path.moveTo(at.x + r, at.y);
      path.arc(at.x, at.y, r, 0, Math.PI * 2);
      ringing = true;
      return true;
    }
    const edge = scene.edge.get(spark.id);
    const pair = edge ? endsOf(scene, edge, riding, mix) : null;
    const life = spark.flame ? SPARK_MS : QUIET_MS;
    if (!edge || !pair || age > life) return false;
    if (!layers[edge.layer] || !visible(...pair)) return true;
    if (riding) {
      const ride = `${scene.ribbonOf.get(edge.id)?.id}@${beat}`;
      if (taken.has(ride)) return true;
      taken.add(ride);
    }
    const progress = age / life;
    const s = spark.flame ? 1 - (1 - progress) ** 2 : progress * progress * (3 - 2 * progress);
    const at = along(...pair, s);
    const cell = `${Math.floor((at.x * camera.k) / 5)} ${Math.floor((at.y * camera.k) / 5)}`;
    if (taken.has(cell)) return true;
    taken.add(cell);
    comets.push({ pair, s, flame: spark.flame });
    return true;
  });
  // Stamped dot by dot, not comet by comet: a change of sprite at every stamp costs the GPU a draw.
  const trail = COMET.slice(0, Math.max(1, Math.floor(COMET_DOTS / Math.max(1, comets.length))));
  for (const dot of [...trail, CALM]) {
    if (!sprites.dots.has(dot)) {
      sprites.dots.set(
        dot,
        dotSprite(dot.radius, dot.alpha, between(skin.edge.tip, skin.edge.active, dot.cool), ratio),
      );
    }
    const sprite = sprites.dots.get(dot);
    if (!sprite) continue;
    const side = sprite.width / ratio;
    for (const { pair, s, flame } of comets) {
      if (flame === (dot === CALM)) continue;
      const at = along(...pair, Math.max(0, s - dot.lag));
      context.drawImage(
        sprite,
        at.x * camera.k + camera.x - side / 2,
        at.y * camera.k + camera.y - side / 2,
        side,
        side,
      );
    }
  }
  if (ringing) {
    world();
    context.strokeStyle = skin.edge.active;
    context.lineWidth = 1.4 * ink;
    rings.forEach((path, fade) => {
      context.globalAlpha = (1 - (fade + 0.5) / 4) * 0.9;
      context.stroke(path);
    });
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  drawLabels(context, scene, state, skin, { width, height, bundled });
  context.globalAlpha = 1;
  return state.sparks.length > 0;
}

/** A link's ends as drawn: its blocks' middles when it rides a ribbon. */
function endsOf(
  scene: Scene,
  edge: MapEdge,
  riding: boolean,
  mix: number,
): readonly [Point, Point] | null {
  if (riding) {
    const ribbon = scene.ribbonOf.get(edge.id);
    return ribbon ? [ribbon.a, ribbon.b] : null;
  }
  const a = scene.node.get(edge.from);
  const b = scene.node.get(edge.to);
  return a && b && a !== b ? [standsAt(a, mix), standsAt(b, mix)] : null;
}

/**
 * The current along a picked path, on a canvas of its own: while it runs, the map under and over it
 * isn't drawn again (BW-06-52). The dots say "this is picked out", not "this is happening": small,
 * sparse, no trail. What happens burns: the comets of a replay.
 */
export function drawFlow(
  context: CanvasRenderingContext2D,
  ratio: number,
  scene: Scene,
  state: Pick<MapState, "camera" | "layers" | "cursor" | "window" | "flow" | "travel">,
  skin: SigmaSkin,
): void {
  const { camera, layers, cursor, window: brushed, flow, travel } = state;
  if (flow.length === 0) return;
  const ink = 1 / camera.k;
  const mix = bundleMix(camera.k);
  const bundled = mix > 0.5;
  const visible = inView(camera, context.canvas.width / ratio, context.canvas.height / ratio);
  const dots = new Path2D();
  const ridden = new Set<string>();
  // As thin as the replay's: thinner close up, where each wire has its own, than on the ribbons,
  // and thinner again once the columns stand close together.
  const near = Math.min(1, Math.max(0.6, gapOf(scene, camera.k) / 90));
  const r = DOT * near * ink;
  const rim = RIM * near * ink;
  const room = flowRoom(r, rim);
  const skip =
    camera.k >= 2
      ? 2 ** -Math.floor(Math.log2(camera.k))
      : 2 ** Math.max(0, Math.ceil(Math.log2((FLOW_ROOM * ink) / FLOW_GAP)));
  let paths = 0;
  for (const edge of flow) {
    if (!layers[edge.layer] || ahead(edge.first, cursor)) continue;
    if (brushed !== null && !brushed.edges.has(edge.id)) continue;
    const pair = endsOf(scene, edge, bundled, mix);
    if (!pair || !visible(...pair)) continue;
    if (bundled) {
      const id = scene.ribbonOf.get(edge.id)?.id ?? "";
      if (ridden.has(id)) continue;
      ridden.add(id);
    }
    paths += 1;
    const length = Math.max(1, Math.hypot(pair[1].x - pair[0].x, pair[1].y - pair[0].y) * 1.08);
    const count = Math.max(1, Math.round(length / FLOW_GAP));
    // Links that leave one wallet together run in step: an even wave is calmer than a scatter.
    const offset = travel / length;
    for (let at = 0; at < count; at += skip) {
      const point = along(...pair, (offset + at / count) % 1);
      const size = room(point, DOT_LEAST * ink);
      if (size === 0) continue;
      dots.moveTo(point.x + size, point.y);
      dots.arc(point.x, point.y, size, 0, Math.PI * 2);
    }
  }
  if (paths === 0) return;
  const { k, x, y } = camera;
  context.setTransform(ratio * k, 0, 0, ratio * k, ratio * x, ratio * y);
  context.globalAlpha = 1;
  context.strokeStyle = skin.background;
  context.lineWidth = 2 * rim;
  context.stroke(dots);
  context.fillStyle = skin.background;
  context.fill(dots);
  context.globalAlpha = flowInk(paths);
  context.fillStyle = skin.edge.current;
  context.fill(dots);
}

/** From a block's middle to where a ribbon's arrowhead stops short of it. */
const endGap = (group: SceneGroup, bundled: boolean, ink: number) =>
  group.crowd
    ? (bundled ? CAPSULE * ink : (group.x1 - group.x0) / 2 + 4) + 2 * ink
    : radiusOf(group.nodes[0] as SceneNode, ink) + 2 * ink;

const litRibbon = (ribbon: Ribbon, focus: Focus) =>
  focus.edges.size < ribbon.edges.length
    ? [...focus.edges].some((id) => ribbon.ids.has(id))
    : ribbon.edges.some((edge) => focus.edges.has(edge.id));

/**
 * Names in screen pixels, so they hold their size at any zoom. What the analyst picked comes first,
 * then lone wallets by how many they deal with, then crowds, then a crowd's own. A name that would
 * sit on another name or on a lone wallet is left out: the tooltip has it. Each stands on a plate of
 * the map's own ground, so what runs behind it never shows between its letters, and each is as
 * clear as it gets or not there: off a picked path there is none (BW-06-54).
 */
function drawLabels(
  context: CanvasRenderingContext2D,
  scene: Scene,
  state: MapState,
  skin: SigmaSkin,
  { width, height, bundled }: { width: number; height: number; bundled: boolean },
) {
  const { camera, cursor, focus } = state;
  const { size } = skin.label;
  const on = (point: Point) => ({
    x: point.x * camera.k + camera.x,
    y: point.y * camera.k + camera.y,
  });
  type Box = { x0: number; y0: number; x1: number; y1: number };
  // What is placed, by coarse cells, so each name is checked against its neighbours only.
  const cells = new Map<string, Box[]>();
  const cellsOf = function* (box: Box) {
    for (let x = Math.floor(box.x0 / 80); x <= Math.floor(box.x1 / 80); x++) {
      for (let y = Math.floor(box.y0 / 40); y <= Math.floor(box.y1 / 40); y++) yield `${x} ${y}`;
    }
  };
  const take = (box: Box) => {
    for (const cell of cellsOf(box)) {
      const list = cells.get(cell);
      if (list) list.push(box);
      else cells.set(cell, [box]);
    }
  };
  const free = (box: Box) => {
    for (const cell of cellsOf(box)) {
      for (const other of cells.get(cell) ?? []) {
        if (box.x0 < other.x1 && box.x1 > other.x0 && box.y0 < other.y1 && box.y1 > other.y0)
          return false;
      }
    }
    return true;
  };

  context.textBaseline = "middle";
  context.textAlign = "left";
  const faces = {
    address: `${skin.label.weight} ${size}px ${skin.label.font}`,
    words: `${skin.label.weight} ${size + 1}px ${skin.label.words}`,
    small: `${skin.label.weight} ${size}px ${skin.label.words}`,
    head: `${skin.label.weight} ${size}px ${skin.label.font}`,
  };
  type Face = keyof typeof faces;
  const measure = (text: string, face: Face) => {
    context.font = faces[face];
    return context.measureText(text).width;
  };
  const plate = ({ x0, y0, x1, y1 }: Box) => {
    context.globalAlpha = PLATE;
    context.fillStyle = skin.label.halo;
    context.beginPath();
    context.roundRect(x0, y0, x1 - x0, y1 - y0, 4);
    context.fill();
    context.globalAlpha = 1;
  };
  const write = (text: string, x: number, y: number, face: Face, colour: string) => {
    context.font = faces[face];
    context.fillStyle = colour;
    context.fillText(text, x, y);
  };

  const shown = (first: number | null, lit: boolean) => !ahead(first, cursor) && (!focus || lit);
  /** What a name can say, the whole of it first: each is tried where the one before had no room. */
  type Wording = { text: string; under: string | null };
  type Name = {
    wordings: readonly Wording[];
    at: Point;
    r: number;
    face: Face;
    /** The side its money doesn't leave from or come in at, where a name beside it is clear. */
    clear: "left" | "right";
    /** Picked: written whole even where it lies on dots and wires. */
    must?: boolean;
  };
  const wordings = (label: string, under: string | null): Wording[] => [
    ...(under ? [{ text: shortLabel(label), under }] : []),
    { text: shortLabel(label), under: null },
    { text: briefLabel(label), under: null },
  ];
  const faceOf = (label: string): Face => (label.includes("…") ? "address" : "words");
  const clearOf = (job: JobKind) => (job === "money-in" || job === "pays-out" ? "left" : "right");
  const names: Name[] = [];
  const lone: SceneNode[] = [];
  const members: SceneNode[] = [];
  const roomy = camera.k >= 0.7;
  for (const node of scene.nodes) {
    const at = on(node);
    if (at.x < -80 || at.x > width + 80 || at.y < -40 || at.y > height + 40) continue;
    const picked = state.selected.has(node.id) || state.hovered === node.id;
    // A crowd's dots only get in the way once they are big enough to tell apart.
    if (!node.group.crowd || camera.k >= 1.1) {
      const r = Math.max(node.r * camera.k, leastOf(node));
      take({ x0: at.x - r, y0: at.y - r, x1: at.x + r, y1: at.y + r });
    }
    if (picked) {
      names.push({
        wordings: [{ text: shortLabel(node.label), under: JOB_LABEL[node.job.kind].toLowerCase() }],
        at,
        r: Math.max(node.r * camera.k, leastOf(node)) + 4,
        face: faceOf(node.label),
        clear: clearOf(node.job.kind),
        must: true,
      });
    } else if (!node.group.crowd) lone.push(node);
    else if (camera.k >= 1.1 && (!focus || focus.nodes.has(node.id))) members.push(node);
  }
  if (camera.k < 1.1) {
    for (const group of scene.groups) {
      if (!group.crowd) continue;
      const a = on({ x: bundled ? group.x : group.x0, y: group.y0 });
      const b = on({ x: bundled ? group.x : group.x1, y: group.y1 });
      take({ x0: a.x - 4, y0: a.y - 3, x1: b.x + 4, y1: b.y + 3 });
    }
  }
  // Each column says how many steps the money took to reach it, or what the case calls it, but over
  // no wallet.
  const top = Math.max(56, scene.bounds.y0 * camera.k + camera.y - 34);
  let edge = Number.NEGATIVE_INFINITY;
  if (height >= SHORT && top < height) {
    for (const column of scene.columns) {
      const middle = column.x * camera.k + camera.x;
      // Whole where it fits, and its first part where the columns are close.
      const name = column.name ?? words(column.step);
      for (const each of name.includes(",") ? [name, name.slice(0, name.indexOf(","))] : [name]) {
        const text = each.toUpperCase();
        const wide = measure(text, "head");
        let x = middle - wide / 2;
        // The outer columns stand near the panel's edge: a head there moves in, never off it.
        if (middle >= 0 && middle <= width)
          x = Math.max(HEAD_EDGE, Math.min(width - HEAD_EDGE - wide, x));
        if (x < edge + 12 || x > width || x + wide < 0) continue;
        const box = { x0: x - 4, y0: top - size, x1: x + wide + 4, y1: top + size };
        if (!free(box)) continue;
        take(box);
        plate(box);
        write(text, x, top, "head", skin.label.muted);
        edge = x + wide;
        break;
      }
    }
  }

  const named = (node: SceneNode, under: string | null): Name => ({
    wordings: wordings(node.label, under),
    at: on(node),
    r: Math.max(node.r * camera.k, leastOf(node)),
    face: faceOf(node.label),
    clear: clearOf(node.job.kind),
  });
  // A part of the case that few wallets play is what a reader looks for, so those have names first.
  const playing = new Map<string, number>();
  for (const { part } of scene.nodes) if (part) playing.set(part, (playing.get(part) ?? 0) + 1);
  const rare = ({ part }: SceneNode) =>
    part !== undefined && (playing.get(part) ?? 0) <= NAMES_FAR ? 1 : 0;
  lone.sort((a, b) => rare(b) - rare(a) || b.partners - a.partners || (a.id < b.id ? -1 : 1));
  // From afar only the busiest have names, so the shape reads first; the rest come in with the zoom.
  const most = lone.length <= NAMES_FAR ? lone.length : namesAt(camera.k);
  const parts = lone.filter((node) => rare(node) === 1).length;
  lone.forEach((node, at) => {
    const lit = focus?.nodes.has(node.id) ?? false;
    if (!shown(node.first, lit)) return;
    if (at >= most + parts && !(lit && focus !== null && focus.nodes.size <= NAMES_FAR * 2)) return;
    names.push(named(node, roomy ? JOB_LABEL[node.job.kind].toLowerCase() : null));
  });
  const crowds = scene.groups
    .filter((group) => group.crowd)
    .sort((a, b) => b.nodes.length - a.nodes.length || (a.id < b.id ? -1 : 1));
  for (const group of bundled ? crowds.slice(0, NAMES_FAR) : crowds) {
    const lit = focus !== null && group.nodes.some((node) => focus.nodes.has(node.id));
    if (!shown(group.first, lit)) continue;
    const at = on({ x: group.x, y: group.y1 });
    names.push({
      wordings: [
        crowdLabel(group),
        `${group.nodes.length} wallets`,
        String(group.nodes.length),
      ].map((text) => ({ text, under: null })),
      at,
      r: bundled ? CAPSULE + 1 : 3.4 * camera.k,
      face: "small",
      clear: clearOf(group.job),
    });
  }
  for (const node of members) if (shown(node.first, true)) names.push(named(node, null));

  // A name longer than what is between two columns lies on the money.
  const room = gapOf(scene, camera.k) * ROOM;
  /** Writes one wording of a name where it fits, and says whether it did. */
  const place = ({ text, under }: Wording, { at, r, face, clear }: Name, anywhere = false) => {
    const wide = measure(text, face);
    const second = under ? measure(under, "small") : 0;
    const most = Math.max(wide, second);
    const tall = under ? size * 2.6 : size * 1.3;
    const right = { x: at.x + r + 7, y: at.y - tall / 2, middle: false };
    const left = { x: at.x - r - 7 - most, y: at.y - tall / 2, middle: false };
    // Under the mark first, then on its clear side, then above, and last where its money runs.
    const spots = [
      { x: at.x - most / 2, y: at.y + r + 6, middle: true },
      clear === "left" ? left : right,
      { x: at.x - most / 2, y: at.y - r - 6 - tall, middle: true },
      // A crowd's words aren't worth covering a line for.
      ...(face === "small" ? [] : [clear === "left" ? right : left]),
    ];
    for (const spot of spots) {
      const box = { x0: spot.x - 4, y0: spot.y - 1, x1: spot.x + most + 4, y1: spot.y + tall + 1 };
      if (box.x0 < 2 || box.x1 > width - 2 || !(anywhere || free(box))) continue;
      take(box);
      plate(box);
      const shift = (own: number) => (spot.middle ? (most - own) / 2 : 0);
      const { color, muted } = skin.label;
      write(
        text,
        spot.x + shift(wide),
        spot.y + size * 0.68,
        face,
        face === "small" ? muted : color,
      );
      if (under) write(under, spot.x + shift(second), spot.y + size * 1.95, "small", muted);
      return true;
    }
    return false;
  };
  for (const name of names) {
    const last = name.wordings.length - 1;
    const written = name.wordings.some(
      (wording, at) =>
        (at === last || measure(wording.text, name.face) <= room) && place(wording, name),
    );
    if (!written && name.must) place(name.wordings[0] as Wording, name, true);
  }
}
