// @vitest-environment jsdom
import { buildIndex } from "@burn/case-model";
import { builtinThemes, type SigmaSkin, sigmaSkin } from "@burn/themes";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { type PromoterName, promoterCase } from "../../../test/promoter-case";
import { JOB_LABEL, jobsOf } from "../../projections/jobs";
import { projectOperation } from "../../projections/operation";
import { layoutCase } from "./columns";
import { createLinkCanvas, FLOATS_A_LINE, type LinkCanvas, type LinkRun } from "./links";
import {
  bundleMix,
  drawFlow,
  drawMap,
  flowStep,
  hitTest,
  type MapState,
  NAMES_FAR,
  namesAt,
  standsAt,
} from "./renderer";
import { buildScene, type MapEdge } from "./scene";
import { trailOf } from "./trace";

const skin = sigmaSkin(builtinThemes[0] as (typeof builtinThemes)[number]) as SigmaSkin;
const { files, named, buyers, crowd } = promoterCase();
const id = (name: PromoterName) => `wallet:solana:${named[name]}`;

/** The case's scene; `as` draws every link in that tier. */
function build(as?: MapEdge["tier"]) {
  const { entities, flows } = projectOperation(buildIndex(files)).current;
  const edges: MapEdge[] = [...flows.values()].map(({ id, from, to, tier, time }) => ({
    id,
    layer: "funds",
    from,
    to,
    tier: as ?? tier,
    first: time,
    times: time === null ? [] : [time],
  }));
  const first = new Map<string, number>();
  for (const edge of edges) {
    for (const end of [edge.from, edge.to]) {
      first.set(end, Math.min(first.get(end) ?? Number.POSITIVE_INFINITY, edge.first as number));
    }
  }
  const wallets = [...entities.values()]
    .filter(({ kind }) => kind === "wallet")
    .map(({ id, label }) => ({ id, label, first: first.get(id) ?? null }));
  const ids = wallets.map((wallet) => wallet.id);
  const jobs = jobsOf(ids, edges);
  const { blocks, places } = layoutCase(ids, edges, jobs);
  return buildScene(wallets, edges, blocks, places, jobs);
}
const scene = build();

/** A canvas that writes down each stroke, fill and word, with the look it was drawn in. */
class Path {
  curves = 0;
  arcs: [number, number, number][] = [];
  starts: [number, number][] = [];
  rects = 0;
  moveTo(x: number, y: number) {
    this.starts.push([x, y]);
  }
  lineTo() {}
  closePath() {}
  bezierCurveTo() {
    this.curves++;
  }
  arc(x: number, y: number, r: number) {
    this.arcs.push([x, y, r]);
  }
  rect() {
    this.rects++;
  }
}
interface Mark {
  kind: "stroke" | "fill";
  path: Path;
  colour: string;
  alpha: number;
  width: number;
  dash: number[];
}
function paper(width = 1400, height = 900) {
  const marks: Mark[] = [];
  const text: string[] = [];
  const at: { text: string; x: number }[] = [];
  const stamps: number[] = [];
  let own = new Path();
  let dash: number[] = [];
  const context = {
    canvas: { width, height },
    globalAlpha: 1,
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 1,
    setTransform() {},
    clearRect() {},
    setLineDash(each: number[]) {
      dash = each;
    },
    beginPath() {
      own = new Path();
    },
    arc: (x: number, y: number, r: number) => own.arc(x, y, r),
    roundRect: () => own.rect(),
    stroke(path: Path = own) {
      const { strokeStyle: colour, globalAlpha: alpha, lineWidth } = context;
      marks.push({ kind: "stroke", path, colour, alpha, width: lineWidth, dash });
    },
    fill(path: Path = own) {
      const { fillStyle: colour, globalAlpha: alpha } = context;
      marks.push({ kind: "fill", path, colour, alpha, width: 0, dash: [] });
    },
    measureText: (each: string) => ({ width: each.length * 7 }),
    fillText: (each: string, x: number) => {
      text.push(each);
      at.push({ text: each, x });
    },
    strokeText() {},
    drawImage: () => stamps.push(context.globalAlpha),
  };
  return { context: context as unknown as CanvasRenderingContext2D, marks, text, at, stamps };
}

const near = { x: 100, y: 450, k: 0.8 };
const far = { x: 100, y: 450, k: 0.2 };
const state = (more: Partial<MapState> = {}): MapState => ({
  camera: near,
  layers: { funds: true, payer: true, signer: true, cosigner: true, dust: true },
  focus: null,
  selected: new Set(),
  hovered: null,
  hoveredGroup: null,
  cursor: null,
  window: null,
  flow: [],
  travel: 0,
  sparks: [],
  now: 1_000,
  ...more,
});
function draw(more: Partial<MapState> = {}, of = scene) {
  const sheet = paper();
  const given = state(more);
  const moving = drawMap(sheet.context, 1, of, given, skin);
  const curves = (where: (mark: Mark) => boolean = () => true) =>
    sheet.marks.filter(where).reduce((sum, { path }) => sum + path.curves, 0);
  return { ...sheet, moving, curves, state: given };
}

const context2d = HTMLCanvasElement.prototype.getContext;
beforeAll(() => {
  vi.stubGlobal("Path2D", Path);
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    return { canvas: this, beginPath() {}, arc() {}, fill() {} };
  } as never;
});
afterAll(() => {
  vi.unstubAllGlobals();
  HTMLCanvasElement.prototype.getContext = context2d;
});

describe("links in WebGL", () => {
  /** A link canvas that keeps the runs it is given. */
  const given = (ready = true) => {
    const runs: LinkRun[] = [];
    const links: LinkCanvas = {
      ready,
      draw: (each) => void runs.push(...each),
      kill() {},
    };
    return { links, runs };
  };
  const drawWith = (links: LinkCanvas | null, more: Partial<MapState> = {}) => {
    const sheet = paper();
    drawMap(sheet.context, 1, scene, state(more), skin, links);
    return sheet.marks.reduce((sum, { path }) => sum + path.curves, 0);
  };
  const count = (runs: readonly LinkRun[]) =>
    runs.reduce((sum, { lines }) => sum + lines.length / FLOATS_A_LINE, 0);

  it("takes every link off the 2D canvas, in the looks they had there", () => {
    const { links, runs } = given();
    expect(drawWith(links)).toBe(0);
    expect(count(runs)).toBe(117);
    const strokes = draw().marks.filter(({ path }) => path.curves > 0);
    expect(runs.map(({ colour, alpha, width }) => [colour, alpha, width])).toEqual(
      strokes.map(({ colour, alpha, width }) => [colour, alpha, width * near.k]),
    );
  });

  it("is told when no link is left, so the last ones go", () => {
    let told = 0;
    const links: LinkCanvas = { ready: true, draw: () => void told++, kill() {} };
    drawWith(links, {
      layers: { funds: false, payer: false, signer: false, cosigner: false, dust: false },
    });
    expect(told).toBe(1);
  });

  it("leaves them on the 2D canvas without WebGL, or once its context is lost", () => {
    expect(drawWith(null)).toBe(117);
    const { links, runs } = given(false);
    expect(drawWith(links)).toBe(117);
    expect(runs).toEqual([]);
    const canvas = document.createElement("canvas");
    canvas.getContext = () => null;
    expect(createLinkCanvas(canvas, () => {}).ready).toBe(false);
  });
});

describe("levels of detail", () => {
  it("draws every link close up, and one ribbon a pair of blocks further out", () => {
    expect(bundleMix(near.k)).toBe(0);
    expect(bundleMix(far.k)).toBe(1);
    expect(draw().curves()).toBe(117);
    // Funder to 4, 3 stages to their buyers, 3 groups of buyers to pool and collector, the public
    // to the pool, the collector to the exchange.
    expect(draw({ camera: far }).curves()).toBe(15);
  });

  it("draws a crowd's wallets close up, and a capsule a crowd further out", () => {
    expect(draw().stamps).toHaveLength(buyers.length + crowd.length);
    const out = draw({ camera: far });
    expect(out.stamps).toHaveLength(0);
    expect(out.marks.filter(({ kind, path }) => kind === "stroke" && path.rects === 1).length).toBe(
      4, // the two squares are one path of two
    );
  });

  it("gives a dense case ribbons at any zoom, and single links only in focus", () => {
    const dense = { ...scene, funds: 100_000 };
    expect(draw({}, dense).curves()).toBe(15);
    const focus = trailOf(scene, id("COLLECTOR"), () => true);
    expect(draw({ focus }, dense).curves()).toBe(15 + focus.edges.size);
  });
});

describe("a tangled case (BW-06-49)", () => {
  // 13 wallets that each pay 13 others: 169 ribbons, the one across from each the widest.
  const side = (name: string) => Array.from({ length: 13 }, (_, at) => `${name}${at}`);
  const [payers, paid] = [side("a"), side("b")];
  const edges: MapEdge[] = payers.flatMap((from, i) =>
    paid.flatMap((to, j) =>
      Array.from({ length: i === j ? 4 : 1 }, (_, n) => ({
        id: `${from}>${to}#${n}`,
        layer: "funds" as const,
        from,
        to,
        tier: "observed" as const,
        first: 1,
        times: [1],
      })),
    ),
  );
  const ids = [...payers, ...paid];
  const jobs = jobsOf(ids, edges);
  const blocks = ids.map((each) => ({
    id: each,
    crowd: false,
    job: jobs.get(each)?.kind ?? ("unknown" as const),
    column: payers.includes(each) ? 0 : 1,
    members: [each],
  }));
  const places = Object.fromEntries(
    ids.map((each, at) => [each, { x: payers.includes(each) ? 0 : 900, y: (at % 13) * 60 }]),
  );
  const tangled = buildScene(
    ids.map((each) => ({ id: each, label: each, first: 1 })),
    edges,
    blocks,
    places,
    jobs,
  );
  const runsOf = (more: Partial<MapState> = {}) => {
    const runs: LinkRun[] = [];
    const links = {
      ready: true,
      draw: (each: readonly LinkRun[]) => runs.push(...each),
      kill() {},
    };
    const given = state({ camera: far, ...more });
    drawMap(paper().context, 1, tangled, given, skin, links as unknown as LinkCanvas);
    return runs.map(({ alpha, width, lines }) => ({
      alpha,
      width,
      count: lines.length / FLOATS_A_LINE,
    }));
  };

  it("draws each block's widest ways in full, the rest as threads, and leaves none out", () => {
    const [threads, main, ...more] = runsOf();
    expect(more).toEqual([]);
    expect(threads).toMatchObject({ width: 1, count: 156 });
    expect(main?.count).toBe(13);
    expect(main?.alpha).toBeGreaterThan((threads?.alpha as number) * 3);
  });

  it("gets thinner as the columns draw together", () => {
    const wide = runsOf().at(-1)?.width as number;
    expect(runsOf({ camera: { ...far, k: 0.05 } }).at(-1)?.width).toBeLessThan(wide);
  });

  it("draws a picked path in full, thread or not", () => {
    const focus = trailOf(tangled, "a3", () => true);
    const lit = runsOf({ focus }).filter(({ alpha }) => alpha > 0.5);
    expect(lit.reduce((sum, { count }) => sum + count, 0)).toBe(13);
  });

  // BW-06-59: what a pick of these links looks like, against the rest of the map.
  const picked = (of: (edge: MapEdge) => boolean) => {
    const lit = edges.filter(of);
    const nodes = new Set(lit.flatMap(({ from, to }) => [from, to]));
    const runs = runsOf({ focus: { nodes, edges: new Set(lit.map(({ id }) => id)) } });
    const strong = Math.max(...runs.map(({ alpha }) => alpha));
    return { strong, wide: Math.max(...runs.map(({ width }) => width)), runs };
  };

  it("softens and narrows the links of a wallet that has very many, and still tells them apart", () => {
    const few = picked(({ from }) => from === "a3");
    const some = picked(({ from }) => payers.indexOf(from) < 5);
    const all = picked(() => true);
    expect(few.strong).toBe(0.95);
    expect(some.strong).toBeLessThan(few.strong);
    expect(all.strong).toBeLessThan(some.strong);
    expect(all.wide).toBeLessThan(few.wide);
    // What is off the path is at 0.1.
    expect(all.strong).toBeGreaterThanOrEqual(0.4);
    // The dots are 2.4 pixels across from afar, and stay inside their line.
    expect(all.wide).toBeGreaterThanOrEqual(2.4);
  });

  it("goes by how many wallets are dealt with, not by how often they paid", () => {
    // 52 links, between 13 pairs.
    const across = picked(({ from, to }) => from.slice(1) === to.slice(1));
    expect(across.strong).toBe(0.95);
  });
});

describe("looks", () => {
  it("draws a link by its tier: solid observed, dashed derived, dotted hypothesis", () => {
    const tiered = (tier: MapEdge["tier"]) => {
      const edges = scene.edges.map((edge) => ({ ...edge, tier }));
      const { marks } = draw({}, { ...scene, edges });
      return marks.find(({ path }) => path.curves > 0) as Mark;
    };
    // Money on record is the ember, whoever sent it (BW-06-37).
    const observed = tiered("observed");
    expect(observed.colour).toBe(skin.edge.active);
    expect(observed.dash).toEqual([]);
    expect(tiered("derived").colour).toBe(skin.tier.derived);
    expect(tiered("derived").dash).toHaveLength(2);
    // Money that names no transaction keeps the ember, in dashes and fainter (BW-07-23).
    const reported = tiered("reported");
    expect(reported.colour).toBe(skin.edge.active);
    expect(reported.dash).toHaveLength(2);
    expect(reported.alpha).toBeLessThan(observed.alpha);
    expect(tiered("hypothesis").colour).toBe(skin.tier.hypothesis);
  });

  it("lights the focus and quiets the rest", () => {
    const focus = trailOf(scene, id("COLLECTOR"), () => true);
    const { curves } = draw({ focus });
    expect(curves(({ alpha }) => alpha > 0.5)).toBe(focus.edges.size);
    expect(curves(({ alpha }) => alpha < 0.2)).toBe(117 - focus.edges.size);
  });

  it("draws reported money solid and fainter from afar, where dashes would be all gaps", () => {
    const ribbon = (tier: MapEdge["tier"]) =>
      draw({ camera: far }, build(tier)).marks.find(({ path }) => path.curves > 0) as Mark;
    expect(ribbon("reported").dash).toEqual([]);
    expect(ribbon("reported").alpha).toBeLessThan(ribbon("observed").alpha);
    // A weaker tier keeps its dashes there.
    expect(ribbon("derived").dash).toHaveLength(2);
  });

  it("leaves what the clock hasn't reached as a ghost in its place", () => {
    const firsts = scene.edges.map(({ first }) => first as number);
    const cursor = Math.min(...firsts);
    const { curves, text } = draw({ cursor });
    expect(curves(({ alpha }) => alpha < 0.05)).toBe(116);
    expect(curves()).toBe(117);
    // A name waits until its wallet appears.
    expect(text).toContain("PROMOTER");
    expect(text).not.toContain("EXCHANGE");
  });

  it("draws nothing for a layer that is off or a link outside the shared window", () => {
    const { layers } = state();
    expect(draw({ layers: { ...layers, funds: false } }).curves()).toBe(0);
    const only = scene.edges[0] as MapEdge;
    const window = { edges: new Set([only.id]), firsts: new Map() };
    expect(draw({ window }).curves()).toBe(1);
  });

  it("names only the busiest from afar, and more with the zoom", () => {
    expect(namesAt(0.2)).toBe(NAMES_FAR);
    expect(namesAt(0.5)).toBeGreaterThan(NAMES_FAR);
    expect(namesAt(0.7)).toBe(Number.POSITIVE_INFINITY);
  });

  it("names lone wallets, crowds and columns", () => {
    const { text } = draw();
    for (const word of ["FUNDER", "COLLECTOR", "START", "4 STEPS"]) expect(text).toContain(word);
    expect(text).toContain("40 wallets · bring money in");
  });

  describe("a column's head", () => {
    const name = "DAI destination, ETH destination";
    const columns = scene.columns.map((column, step) => ({ ...column, name: `${name} ${step}` }));
    const width = 1400;
    /** The heads drawn, with where each starts and ends. */
    const heads = (camera: typeof near, named = columns) =>
      draw({ camera }, { ...scene, columns: named })
        .at.filter(({ text }) => text.startsWith("DAI DESTINATION"))
        .map(({ text, x }) => ({ text, x0: x, x1: x + text.length * 7 }));
    const [first, last] = [columns[0], columns.at(-1)] as [
      (typeof columns)[0],
      (typeof columns)[0],
    ];
    /** The first column at `from` and the last at `to`, in the panel's px. */
    const between = (from: number, to: number) => {
      const k = (to - from) / (last.x - first.x);
      return { x: from - first.x * k, y: 450, k };
    };

    it("moves in from the panel's edge rather than off it", () => {
      const drawn = heads(between(20, width - 20), [first, last]);
      expect(drawn.map(({ text }) => text)).toEqual(
        [first.name, last.name].map((n) => n.toUpperCase()),
      );
      expect(drawn[0]?.x0).toBeGreaterThan(0);
      expect(drawn[1]?.x1).toBeLessThan(width);
    });

    it("says its first part alone where two would touch, and leaves with its column", () => {
      const drawn = heads(between(500, 720), [first, last]);
      expect(drawn.map(({ text }) => text)).toEqual([first.name.toUpperCase(), "DAI DESTINATION"]);
      expect(heads(between(-900, -500), [first, last])).toEqual([]);
    });
  });

  it("says less of a name where the columns are close together (BW-06-48)", () => {
    const { text } = draw({ camera: far });
    expect(text).not.toContain("40 wallets · bring money in");
    expect(text.some((each) => each === "40 wallets" || each === "40")).toBe(true);
  });

  it("writes the whole name of what is picked, however little room there is", () => {
    const long = "Kraken hot wallet 7";
    const of = {
      ...scene,
      nodes: scene.nodes.map((node) =>
        node.id === id("COLLECTOR") ? { ...node, label: long } : node,
      ),
    };
    expect(draw({ camera: far, hovered: id("COLLECTOR") }, of).text).toContain(long);
    expect(draw({ camera: far }, of).text).not.toContain(long);
  });

  it("stands every name and heading on a plate of the map's own ground (BW-06-54)", () => {
    const { marks, text } = draw();
    // A crowd's capsule stands on the ground too, at full strength.
    const plates = marks.filter(
      ({ path, colour, alpha }) => path.rects > 0 && colour === skin.label.halo && alpha < 1,
    );
    // A name and the job under it share one.
    const jobs = new Set(Object.values(JOB_LABEL).map((label) => label.toLowerCase()));
    expect(plates).toHaveLength(text.filter((each) => !jobs.has(each)).length);
    for (const { alpha } of plates) expect(alpha).toBeGreaterThan(0.8);
  });

  it("names what is on a picked path and nothing off it, instead of fading the rest", () => {
    const focus = trailOf(scene, id("COLLECTOR"), () => true);
    const { text } = draw({ focus, selected: new Set([id("COLLECTOR")]) });
    expect(text).toContain("COLLECTOR");
    const off = scene.nodes.filter(({ id, group }) => !focus.nodes.has(id) && !group.crowd);
    expect(off.length).toBeGreaterThan(0);
    for (const { label } of off) expect(text).not.toContain(label);
  });

  it("leaves a heading out where a wallet has slid under it", () => {
    const column = scene.columns[0] as { x: number };
    const wallet = scene.nodes.find(({ x, group }) => x === column.x && !group.crowd);
    const { x, y } = wallet as { x: number; y: number };
    const over = (top: number) => ({ x: 300 - x * 0.8, y: top - y * 0.8, k: 0.8 });
    expect(draw({ camera: over(450) }).text).toContain("START");
    expect(draw({ camera: over(56) }).text).not.toContain("START");
  });
});

describe("the current along a picked path", () => {
  const flow = scene.edges.filter(({ from }) => from === id("COLLECTOR"));
  const { x, y } = scene.node.get(id("COLLECTOR")) as { x: number; y: number };
  /** The camera at a zoom, with the picked wallet in the middle. */
  const at = (k: number) => ({ x: 700 - x * k, y: 450 - y * k, k });
  const run = (more: Partial<MapState> = {}) => {
    const sheet = paper();
    drawFlow(sheet.context, 1, scene, state({ flow, ...more }), skin);
    const [dots] = sheet.marks;
    const { k } = more.camera ?? near;
    return {
      ...sheet,
      alpha: dots?.alpha as number,
      arcs: dots?.path.arcs ?? [],
      wide: (dots?.path.arcs[0]?.[2] as number) * 2 * k,
    };
  };

  it("is calm dots in one fill, and nothing on it burns (BW-06-49)", () => {
    const { marks, stamps } = run();
    expect(marks).toHaveLength(1);
    expect(marks[0]).toMatchObject({ kind: "fill", colour: skin.edge.current });
    expect(marks[0]?.path.arcs.length).toBeGreaterThanOrEqual(flow.length);
    expect(stamps).toHaveLength(0);
    // The map itself draws none of them, and doesn't keep moving for them (BW-06-52).
    expect(draw({ flow }).marks).toHaveLength(draw().marks.length);
    expect(draw({ flow }).moving).toBe(false);
  });

  it("is as thin at any zoom close up, and thinner and sparser from afar", () => {
    expect(run().wide).toBeCloseTo(2.4, 1);
    expect(run({ camera: at(3) }).wide).toBeCloseTo(2.4, 1);
    expect(run({ camera: { ...far, k: 0.05 } }).wide).toBeLessThan(run().wide);
    expect(run({ camera: { ...far, k: 0.05 } }).arcs.length).toBeLessThanOrEqual(run().arcs.length);
  });

  it("stays inside its line, and is told from it by its colour at full strength (BW-06-57)", () => {
    const edges = new Set(flow.map(({ id: each }) => each));
    const focus = { nodes: new Set([id("COLLECTOR"), ...flow.map(({ to }) => to)]), edges };
    for (const camera of [at(1), at(3)]) {
      const lit = draw({ camera, focus }).marks.filter(
        ({ path, alpha }) => path.curves > 0 && alpha > 0.9,
      );
      const line = Math.min(...lit.map(({ width }) => (width as number) * camera.k));
      expect(run({ camera }).wide).toBeLessThanOrEqual(line);
      expect(run({ camera, flow: flow.slice(0, 1) }).alpha).toBe(1);
    }
  });

  it("runs no faster on screen the closer the zoom (BW-06-52)", () => {
    const onScreen = (k: number) => flowStep(16, k) * k;
    expect(onScreen(4)).toBeCloseTo(onScreen(1));
    expect(onScreen(0.3)).toBeLessThan(onScreen(1));
  });

  it("falls behind after a late frame instead of jumping", () => {
    expect(flowStep(33, 1)).toBeGreaterThan(flowStep(16, 1));
    expect(flowStep(400, 1)).toBeCloseTo(flowStep(34, 1));
  });

  it("keeps every dot where it was on its link through a zoom, and adds some between", () => {
    const before = run({ camera: at(1), travel: 40 }).arcs;
    const after = run({ camera: at(4), travel: 40 }).arcs.map(([x, y]) => `${x} ${y}`);
    expect(after.length).toBeGreaterThan(before.length);
    for (const [x, y] of before) expect(after).toContain(`${x} ${y}`);
  });

  it("is fainter the more paths are lit, so a full screen stays calm", () => {
    const all = scene.edges.filter(({ layer }) => layer === "funds");
    expect(all.length).toBeGreaterThan(100);
    expect(run({ flow: all }).alpha).toBeLessThan(run().alpha - 0.1);
    expect(run({ flow: all }).alpha).toBeGreaterThanOrEqual(0.4);
  });

  it("is only on what is shown", () => {
    const { layers } = state();
    expect(run({ layers: { ...layers, funds: false } }).marks).toHaveLength(0);
    expect(run({ window: { edges: new Set(), firsts: new Map() } }).marks).toHaveLength(0);
    expect(run({ flow: [] }).marks).toHaveLength(0);
  });
});

describe("motion", () => {
  const edge = scene.edges.find(({ from }) => from === id("COLLECTOR")) as MapEdge;
  const spark = { kind: "edge" as const, id: edge.id, start: 900, flame: true };

  it("draws a comet as five dots while it lives, then forgets it", () => {
    const dots = draw().stamps.length;
    const live = draw({ sparks: [spark] });
    expect(live.stamps.length).toBe(dots + 5);
    expect(live.moving).toBe(true);
    const done = draw({ sparks: [spark], now: 9_000 });
    expect(done.state.sparks).toEqual([]);
    expect(done.moving).toBe(false);
  });

  it("sends comets that left together down one ribbon as one", () => {
    const sparks = scene.edges
      .filter(({ from, to }) => from === id("STAGE-1") && to !== id("POOL"))
      .map((each) => ({ ...spark, id: each.id }));
    expect(sparks).toHaveLength(8);
    expect(draw({ camera: far, sparks }).stamps).toHaveLength(5);
  });
});

describe("hitTest", () => {
  const at = (camera: typeof near, x: number, y: number) =>
    hitTest(scene, camera, x * camera.k + camera.x, y * camera.k + camera.y);

  it("finds the wallet under the pointer, close up", () => {
    for (const node of scene.nodes) expect(at(near, node.x, node.y).node?.id).toBe(node.id);
    expect(at(near, -9_000, 0)).toEqual({ node: null, group: null });
  });

  it("slides a crowd's wallets out of their capsule, and finds them where they are drawn", () => {
    const node = scene.nodes.find(
      (each) => each.group.crowd && Math.abs(each.x - each.group.x) > 1,
    ) as (typeof scene.nodes)[number];
    expect(standsAt(node, 1).x).toBe(node.group.x);
    expect(standsAt(node, 0).x).toBe(node.x);
    const k = 0.32;
    const { x, y } = standsAt(node, bundleMix(k));
    expect(Math.abs(x - node.group.x)).toBeLessThan(Math.abs(node.x - node.group.x));
    expect(hitTest(scene, { x: 0, y: 0, k }, x * k, y * k).node).toBe(node);
  });

  it("finds a capsule further out, and still each lone wallet", () => {
    const public_ = scene.node.get(`wallet:solana:${crowd[0]}`)?.group;
    expect(at(far, public_?.x as number, public_?.y as number)).toEqual({
      node: null,
      group: public_,
    });
    const pool = scene.node.get(id("POOL"));
    expect(at(far, pool?.x as number, pool?.y as number).node?.id).toBe(id("POOL"));
  });
});
