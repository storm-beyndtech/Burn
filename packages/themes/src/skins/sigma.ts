import { typography } from "@burn/tokens";
import type { Theme } from "../schema";

/**
 * BW-06-07: how the knowledge-graph views draw, read from a theme (09-visualization). sigma.js
 * draws with WebGL, which takes colour values rather than CSS variables, so the skin is plain
 * data built from the theme's tokens. A theme switch hands the views a new skin, and they apply it
 * through sigma's settings and reducers without rebuilding the graph.
 *
 * The roles follow the replay's map (rugburn-client `map-renderer.ts` at `33d4a49`): nodes and
 * edges at rest are quiet, the clock is ember, an address is mono.
 */
export interface SigmaSkin {
  /** The canvas behind the graph: the Workspace's base surface. */
  background: string;
  node: {
    rest: string;
    selected: string;
    /** Rings the hovered node and marks its neighbours. */
    hovered: string;
  };
  edge: {
    rest: string;
    /** The active trace, and edges of the selection. */
    active: string;
    /** The hot tip of what burns along it in a replay, as in the Burn mark (BW-06-49). */
    tip: string;
    /** The calm dots that run along a picked path. */
    current: string;
  };
  /** Edge colour by tier, drawn with the line style 09-visualization gives each tier. */
  tier: { observed: string; derived: string; hypothesis: string };
  /**
   * A colour per role a wallet plays for another (ADR-031), for OperationMap's role links: the role
   * tokens, set clear of each other, the tiers, the ember and the map's own colours (BW-06-22).
   */
  role: { payer: string; signer: string; cosigner: string };
  /**
   * A colour per job a wallet does (ADR-044), for its mark on the map and in the graph (BW-06-36):
   * green where money comes in, the ember and its tint where it moves on, purple where it gathers
   * or stops. The money itself is `edge.active`. A wallet no rule fits keeps `node.rest`.
   */
  job: {
    "money-in": string;
    "pays-out": string;
    "passes-on": string;
    collects: string;
    "end-of-trail": string;
  };
  label: {
    color: string;
    /** What a name is or does, under it or beside it. */
    muted: string;
    /** The plate behind a label that sits over edges. */
    halo: string;
    /** Addresses and signatures. */
    font: string;
    /** Names and words. */
    words: string;
    /** In CSS pixels. */
    size: number;
    weight: string;
  };
  /** A node colour per knowledge-graph node kind, for GraphView. */
  kind: Record<SkinNodeKind, string>;
  /** Colour-group colours in rule order (`--viz-group-1` …): the only colours a group may take. */
  groups: readonly string[];
}

/** The node kinds 02-architecture's index holds; the skin colours each one. */
export const skinNodeKinds = [
  "note",
  "wallet",
  "token",
  "tx",
  "program",
  "observation",
  "hypothesis",
  "receipt",
  "claim",
  "unresolved",
] as const;
export type SkinNodeKind = (typeof skinNodeKinds)[number];

export function sigmaSkin(theme: Theme): SigmaSkin {
  const token = (name: string) => {
    const value = theme.colors[name];
    if (value === undefined) throw new Error(`theme ${theme.id} has no ${name}`);
    return value;
  };
  const groups: string[] = [];
  for (let index = 1; theme.colors[`viz-group-${index}`] !== undefined; index++) {
    groups.push(token(`viz-group-${index}`));
  }
  return {
    background: token("surface-0"),
    node: {
      rest: token("map-node"),
      selected: token("map-node-selected"),
      hovered: token("ember"),
    },
    edge: {
      rest: token("map-edge"),
      active: token("map-edge-active"),
      tip: token("ember-tip"),
      current: token("map-current"),
    },
    tier: {
      observed: token("evidence-observed"),
      derived: token("evidence-derived"),
      hypothesis: token("evidence-hypothesis"),
    },
    role: {
      payer: token("role-payer"),
      signer: token("role-signer"),
      cosigner: token("role-cosigner"),
    },
    job: {
      "money-in": token("job-money-in"),
      "pays-out": token("job-pays-out"),
      "passes-on": token("job-passes-on"),
      collects: token("job-collects"),
      "end-of-trail": token("job-end-of-trail"),
    },
    label: {
      color: token("map-label"),
      muted: token("text-muted"),
      halo: token("surface-0"),
      font: typography.fontMono,
      words: typography.fontUi,
      size: Number.parseFloat(typography.textXs),
      weight: typography.weightRegular,
    },
    kind: Object.fromEntries(skinNodeKinds.map((kind) => [kind, token(`kind-${kind}`)])) as Record<
      SkinNodeKind,
      string
    >,
    groups,
  };
}
