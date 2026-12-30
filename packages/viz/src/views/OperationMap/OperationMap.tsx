import type { CaseIndex, Standing } from "@burn/case-model";
import type { SigmaSkin } from "@burn/themes";
import {
  IconButton,
  Legend,
  type LegendItem,
  Toolbar,
  ToolbarGroup,
  VisuallyHidden,
} from "@burn/ui";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Positions } from "../../layout/layout";
import { CameraControls } from "../../parts/Camera";
import { Scrubber } from "../../parts/Scrubber";
import { prefersReducedMotion } from "../../parts/SigmaStage";
import { VizTooltip } from "../../parts/VizTooltip";
import { createCaseClock } from "../../projections/clock";
import { JOB_KEY, JOB_LABEL, jobsOf } from "../../projections/jobs";
import { type OperationProjection, projectOperation } from "../../projections/operation";
import { reportedWords } from "../../projections/standing";
import {
  type SelectionStore,
  selection as sessionSelection,
  useSelection,
} from "../../store/selection";
import { layoutCase, type Places, placeCase } from "./columns";
import styles from "./OperationMap.module.css";
import { crowdLabel, type Focus, type Spark, type WindowView } from "./renderer";
import { createReplay, type ReplayEvent } from "./replay";
import { buildScene, firstsOf, type MapEdge, type OperationLayer, surer } from "./scene";
import { nearby, trailOf } from "./trace";
import { useCaseCanvas } from "./useCaseCanvas";

/** A colour token name, as the legend takes it. */
type ColorToken = LegendItem["token"];

/** The map's layers: the value that moved, the three roles a wallet plays for another, and dust. */
export type { OperationLayer };
export const operationLayers: readonly OperationLayer[] = [
  "funds",
  "payer",
  "signer",
  "cosigner",
  "dust",
];

/** OperationMap's UI state: plain data, kept by the view state store (BW-06-02) under its stateKey. */
export interface OperationMapState {
  /** Which layers are drawn. A hidden layer's wallets keep their places. */
  layers: Record<OperationLayer, boolean>;
  /** Where each wallet stands, by id: presentation state, never written to the case. */
  positions: Positions;
}

export const defaultOperationMapState: OperationMapState = {
  // The money first: a role is one key away, and thousands of them hide the money. Dust shows, so
  // the bait in a case is seen for what it is.
  layers: { funds: true, payer: false, signer: false, cosigner: false, dust: true },
  positions: {},
};

export type OperationMapProps = {
  /** The case's knowledge-graph index; null while the case loads. */
  index: CaseIndex | null;
  /** Why the case couldn't be read. Shown instead of the map. */
  error?: string | null;
  /** Colours and label type from the active theme (BW-06-07). A new skin recolours in place. */
  skin: SigmaSkin;
  /** Controlled state, from the view state store; the view keeps its own when absent. */
  state?: OperationMapState;
  onStateChange?: (next: OperationMapState) => void;
  /** The selection every view shares, with the replay's clock; the session's store by default. */
  store?: SelectionStore;
  /** Behind another tab: the canvas holds its redraws until it shows (BW-06-23). */
  hidden?: boolean;
  className?: string;
};

const LAYER_LABEL: Record<OperationLayer, string> = {
  funds: "Funds",
  payer: "Fee payers",
  signer: "Signers",
  cosigner: "Co-signers",
  dust: "Dust",
};
type Role = Exclude<OperationLayer, "funds" | "dust">;
/** The legend names a role's line by what the wallet did. */
const LAYER_LINK: Record<Role, string> = {
  payer: "Paid the fee",
  signer: "Signed",
  cosigner: "Co-signed",
};
/** Each role's colour token, as the skin reads it (BW-06-22). */
const ROLE_TOKEN: Record<Role, ColorToken> = {
  payer: "rolePayer",
  signer: "roleSigner",
  cosigner: "roleCosigner",
};
const TIER_LINK: Record<Standing, string> = {
  observed: "Money",
  reported: "Reported, no signature",
  derived: "Derived funds",
  hypothesis: "Hypothesis funds",
};
const TIER_TOKEN: Record<Standing, ColorToken> = {
  observed: "mapEdgeActive",
  reported: "mapEdgeActive",
  derived: "evidenceDerived",
  hypothesis: "evidenceHypothesis",
};
/** One pass of the whole case, as the replay's clock runs (rugburn-client `case-workstation.tsx`). */
export const REPLAY_MS = 16_000;
/** Play crosses a folded wait this many times faster, as the replay does. */
const BREAK_SPEED = 7;
/** At most this many sparks start on one move; a jump across the case shows a sample. */
const SPARKS_PER_MOVE = 160;
const RINGS_PER_MOVE = 40;
/** Under reduced motion, links whose flows the cursor crossed in this share of the case stay lit. */
const TRAIL_SHARE = 1_100 / REPLAY_MS;

const day = (time: number) => new Date(time).toISOString().slice(0, 10);
const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

type Day = readonly [number, number];
interface MapData {
  wallets: { id: string; label: string; first: number | null; part?: string; stage?: number }[];
  edges: MapEdge[];
  /** The funds edge each flow belongs to. */
  edgeOfFlow: Map<string, string>;
  /** Dated flows, for the clock and the comets. */
  flowEvents: ReplayEvent[];
  flowCount: number;
  /** How many of them name no transaction. */
  reported: number;
}

/** Turns the operation projection into the map's wallets and links. */
function mapData(operation: OperationProjection): MapData {
  const wallets = [...operation.entities.values()]
    .filter((entity) => entity.kind === "wallet")
    .map(({ id, label, part, stage }) => ({
      id,
      label,
      ...(part !== undefined && { part }),
      ...(stage !== undefined && { stage }),
    }));
  const funds = new Map<string, MapEdge & { times: number[]; days?: Day[] }>();
  const edgeOfFlow = new Map<string, string>();
  const txWhen = new Map<string, { time: number; day: Day | undefined }>();
  const flowEvents: ReplayEvent[] = [];
  let reported = 0;
  for (const flow of operation.flows.values()) {
    // Dust is a link of its own, never summed with money between the same two.
    const layer = flow.dust ? "dust" : "funds";
    const id = `${layer}:${flow.from}->${flow.to}:${flow.asset}`;
    let edge = funds.get(id);
    if (!edge) {
      edge = {
        id,
        layer,
        from: flow.from,
        to: flow.to,
        tier: flow.tier,
        first: null,
        times: [],
      };
      funds.set(id, edge);
    }
    edgeOfFlow.set(flow.id, id);
    if (flow.tier === "reported") reported++;
    if (surer(flow.tier, edge.tier)) edge.tier = flow.tier;
    if (flow.time === null) continue;
    if (flow.day) {
      edge.days ??= [];
      edge.days.push(flow.day);
    } else edge.times.push(flow.time);
    if (edge.first === null || flow.time < edge.first) edge.first = flow.time;
    flowEvents.push({ id: flow.id, from: flow.from, to: flow.to, time: flow.time });
    if (flow.tx !== null) {
      const seen = txWhen.get(flow.tx);
      if (!seen || flow.time < seen.time) txWhen.set(flow.tx, { time: flow.time, day: flow.day });
    }
  }
  for (const edge of funds.values()) edge.times.sort((a, b) => a - b);
  const roles: MapEdge[] = [];
  for (const role of operation.roles.values()) {
    const seen = role.txs.flatMap((tx) => txWhen.get(tx) ?? []).sort((a, b) => a.time - b.time);
    const days = seen.flatMap(({ day }) => (day ? [day] : []));
    roles.push({
      id: role.id,
      layer: role.role,
      from: role.from,
      to: role.to,
      tier: role.txs.length === 0 ? "reported" : null,
      first: seen[0]?.time ?? null,
      times: seen.flatMap(({ time, day }) => (day ? [] : [time])),
      ...(days.length > 0 && { days }),
    });
  }
  const edges = [...funds.values(), ...roles];
  // A wallet shows from its first dated link on; one with none shows throughout.
  const first = new Map<string, number>();
  for (const edge of edges) {
    if (edge.first === null) continue;
    for (const end of [edge.from, edge.to]) {
      const seen = first.get(end);
      if (seen === undefined || edge.first < seen) first.set(end, edge.first);
    }
  }
  return {
    wallets: wallets.map((wallet) => ({ ...wallet, first: first.get(wallet.id) ?? null })),
    edges,
    edgeOfFlow,
    flowEvents,
    flowCount: operation.flows.size,
    reported,
  };
}

/**
 * What the map stands on: each wallet's job and place, from every funds link. A case that says where
 * its wallets stand is laid out by that, and its columns have the names of the parts in them.
 */
function planOf({ wallets, edges }: MapData) {
  const ids = wallets.map((wallet) => wallet.id);
  const moved = edges
    .filter(({ layer }) => layer === "funds" || layer === "dust")
    .map((edge) => ({ ...edge, dust: edge.layer === "dust" }));
  const jobs = jobsOf(ids, moved);
  const linked = new Map<string, number>();
  for (const { from, to, dust } of moved) {
    if (dust) continue;
    for (const end of [from, to]) linked.set(end, (linked.get(end) ?? 0) + 1);
  }
  const stages = new Map<number, Map<string, { links: number; wallets: number }>>();
  const stageOf = new Map<string, number>();
  for (const { id, stage, part } of wallets) {
    if (stage === undefined) continue;
    stageOf.set(id, stage);
    const parts = stages.get(stage) ?? new Map<string, { links: number; wallets: number }>();
    stages.set(stage, parts);
    if (part === undefined) continue;
    const seen = parts.get(part) ?? { links: 0, wallets: 0 };
    parts.set(part, { links: seen.links + (linked.get(id) ?? 0), wallets: seen.wallets + 1 });
  }
  const names = new Map<number, string>();
  for (const [stage, parts] of stages) {
    const known = [...parts]
      .map(([part, { links, wallets }]) => [part, links / wallets] as const)
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    // The two busiest parts name a column, by links to a wallet; a wallet that plays both adds no third.
    const name = known
      .map(([part]) => part)
      .filter((part) => !part.includes(","))
      .slice(0, 2)
      .join(", ");
    if (name) names.set(stage, name);
  }
  const funds = moved.filter((edge) => !edge.dust);
  return { jobs, names, layout: layoutCase(ids, funds, jobs, stageOf) };
}

/**
 * Where the map stands each wallet, for a view that starts from the same picture; null when the case
 * gives no stages, and the views place it each in their own way.
 */
export function stagedPlaces(index: CaseIndex): Places | null {
  const data = mapData(projectOperation(index).current);
  return data.wallets.some(({ stage }) => stage !== undefined) ? planOf(data).layout.places : null;
}

/** The link has a flow inside the shared time window, or no dated flow to judge by. */
function inWindow(edge: MapEdge, window: readonly [number, number] | null) {
  if (!window || (edge.times.length === 0 && !edge.days)) return true;
  const [from, to] = window;
  // Binary search for the first time at or after the window's start.
  let low = 0;
  let high = edge.times.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((edge.times[middle] as number) < from) low = middle + 1;
    else high = middle;
  }
  if (low < edge.times.length && (edge.times[low] as number) <= to) return true;
  return edge.days?.some(([first, last]) => first <= to && last >= from) ?? false;
}

/** The same places, value for value, so the scene isn't built again for them. */
function samePlaces(a: Places, b: Places) {
  const ids = Object.keys(a);
  return (
    ids.length === Object.keys(b).length &&
    ids.every((id) => a[id]?.x === b[id]?.x && a[id]?.y === b[id]?.y)
  );
}

/**
 * The case map (ADR-044): wallets in columns by how many steps money took to reach them, the value
 * that moved between them, and the job each did, with the rule that says so. Drawn on one canvas,
 * ported from the replay's map. It reads and writes the shared selection and clock, so a wallet
 * picked here is picked in the graph, the timeline and the Inspector.
 *
 * Neither the clock, a layer nor a filter moves a wallet: what the cursor hasn't reached waits as a
 * ghost in its place. Playing runs a comet along each flow the cursor crosses; under reduced motion
 * the links just crossed light up instead, so the order still shows without particles.
 */
export function OperationMap({
  index,
  error = null,
  skin,
  state: controlled,
  onStateChange,
  store = sessionSelection,
  hidden = false,
  className,
}: OperationMapProps) {
  const [own, setOwn] = useState(defaultOperationMapState);
  const state = controlled ?? own;
  const stateRef = useRef(state);
  stateRef.current = state;
  const setState = useCallback(
    (update: (previous: OperationMapState) => OperationMapState) => {
      const next = update(stateRef.current);
      stateRef.current = next;
      if (!controlled) setOwn(next);
      onStateChange?.(next);
    },
    [controlled, onStateChange],
  );
  const selectedIds = useSelection((s) => s.selectedIds, store);
  const hoveredId = useSelection((s) => s.hoveredId, store);
  const sharedWindow = useSelection((s) => s.timeWindow, store);

  // Nothing to project while the case is loading or couldn't be read.
  const data = useMemo(
    () => (index && !error ? mapData(projectOperation(index).current) : null),
    [index, error],
  );
  // The clock spans the dated flows; a role's time is its transactions' first flow, so it falls inside.
  const flowReplay = useMemo(() => createReplay(data?.flowEvents ?? []), [data]);
  const domain = flowReplay.domain;
  const elastic = useMemo(
    () => createCaseClock(flowReplay.order.map((flow) => flow.time as number)) ?? undefined,
    [flowReplay],
  );
  const census = useMemo(() => {
    const counts = { funds: 0, payer: 0, signer: 0, cosigner: 0, dust: 0 };
    for (const edge of data?.edges ?? []) counts[edge.layer]++;
    return counts;
  }, [data]);

  // Where every wallet stands and what it did, from every funds link, whatever the clock or the
  // layers show, so neither moves anything. Computed here: the whole launch desk takes 150ms.
  const plan = useMemo(() => (data ? planOf(data) : null), [data]);
  const settled = useRef<Places>({});
  const places = useMemo(() => {
    if (!plan) return {};
    // A wallet the analyst has seen stays where it was; only a new one is placed.
    const next = placeCase(plan.layout, state.positions);
    if (!samePlaces(next, settled.current)) settled.current = next;
    return settled.current;
  }, [plan, state.positions]);
  useEffect(() => {
    if (!plan || Object.keys(places).every((id) => stateRef.current.positions[id])) return;
    setState((previous) => ({ ...previous, positions: { ...previous.positions, ...places } }));
  }, [plan, places, setState]);
  const scene = useMemo(
    () =>
      data && plan
        ? buildScene(data.wallets, data.edges, plan.layout.blocks, places, plan.jobs, plan.names)
        : null,
    [data, plan, places],
  );
  const asComputed = useMemo(() => !plan || samePlaces(places, plan.layout.places), [plan, places]);
  const relayout = () => {
    if (!plan) return;
    const fresh = plan.layout.places;
    setState((previous) => ({ ...previous, positions: { ...previous.positions, ...fresh } }));
  };

  // The clock is the store's, shared with the timeline (BW-06-20); null is the end of the case.
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const reduced = useMemo(prefersReducedMotion, []);
  const cursor = useSelection((s) => s.cursor, store);
  const at = Math.min(domain?.[1] ?? 0, Math.max(domain?.[0] ?? 0, cursor ?? domain?.[1] ?? 0));

  // Under reduced motion, the links whose flows the cursor just crossed stay lit for a moment of
  // the case's time, in order, in place of comets. Keyed by its links, so the look changes only
  // when a link joins or leaves the trail.
  const trailKey = useMemo(() => {
    if (!reduced || cursor === null || !elastic || !data) return "";
    const lit = new Set<string>();
    const back = elastic.timeAt(elastic.placeOf(cursor) - TRAIL_SHARE);
    for (const flow of flowReplay.crossed(back, cursor)) {
      const edge = data.edgeOfFlow.get(flow.id);
      if (edge) lit.add(edge);
    }
    return [...lit].sort().join("\n");
  }, [reduced, cursor, elastic, data, flowReplay]);
  const justCrossed = useMemo(
    () => new Set(trailKey === "" ? [] : trailKey.split("\n")),
    [trailKey],
  );

  const { layers } = state;
  // The shared time window: the links with a flow in it, and what each ribbon still carries.
  const brushed = useMemo((): WindowView | null => {
    if (!scene || !sharedWindow) return null;
    const edges = new Set<string>();
    for (const edge of scene.edges) if (inWindow(edge, sharedWindow)) edges.add(edge.id);
    const firsts = new Map<string, Float64Array>();
    for (const ribbon of scene.ribbons) {
      const shown = ribbon.edges.filter((edge) => edges.has(edge.id));
      if (shown.length > 0) firsts.set(ribbon.id, firstsOf(shown));
    }
    return { edges, firsts };
  }, [scene, sharedWindow]);

  // What is lit: one selected wallet's trail, several wallets' own links, or the hovered wallet's.
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const shown = useCallback((edge: MapEdge) => layers[edge.layer], [layers]);
  const picked = useMemo(
    () => selectedIds.filter((id) => scene?.node.has(id)),
    [selectedIds, scene],
  );
  const trail = useMemo(
    () => (scene && picked.length === 1 ? trailOf(scene, picked[0] as string, shown) : null),
    [scene, picked, shown],
  );
  const chosen = useMemo((): Focus | null => {
    if (trail) return trail;
    return scene && picked.length > 1 ? nearby(scene, picked, shown) : null;
  }, [scene, picked, shown, trail]);
  const focus = useMemo((): Focus | null => {
    if (!scene) return null;
    const base = chosen ?? (hoveredId ? nearby(scene, [hoveredId], shown) : null);
    if (justCrossed.size === 0) return base && base.nodes.size > 0 ? base : null;
    // Reduced motion: what the clock just crossed is lit with it.
    const nodes = new Set(base?.nodes);
    const edges = new Set([...(base?.edges ?? []), ...justCrossed]);
    for (const id of justCrossed) {
      const edge = scene.edge.get(id);
      if (edge) nodes.add(edge.from).add(edge.to);
    }
    return { nodes, edges };
  }, [scene, chosen, hoveredId, shown, justCrossed]);
  const flow = useMemo(
    () => (scene && chosen ? [...chosen.edges].flatMap((id) => scene.edge.get(id) ?? []) : []),
    [scene, chosen],
  );
  const look = useMemo(
    () => ({ layers, focus, selected, hovered: hoveredId, cursor, window: brushed, flow }),
    [layers, focus, selected, hoveredId, cursor, brushed, flow],
  );
  const describe = (id: string) => {
    const node = scene?.node.get(id);
    return node
      ? `${node.label}, ${node.part?.toLowerCase() ?? "wallet"}, ${JOB_LABEL[node.job.kind].toLowerCase()}. ${node.job.rule}.`
      : null;
  };
  // A wallet or a crowd dragged by hand: a place of the analyst's, kept as any other is.
  const move = useCallback(
    (ids: readonly string[], dx: number, dy: number) =>
      setState((previous) => {
        const positions = { ...previous.positions };
        for (const id of ids) {
          const from = positions[id] ?? settled.current[id];
          if (from) positions[id] = { x: from.x + dx, y: from.y + dy };
        }
        return { ...previous, positions };
      }),
    [setState],
  );
  const stage = useCaseCanvas({ scene, look, skin, store, describe, paused: hidden, move });
  const { tip, spark } = stage;

  // Every forward move of the clock sends sparks, whoever moved it: this map's Play or step, or a
  // click on the timeline. Playing burns; a step or a click moves one calm dot a link.
  useEffect(() => {
    if (!domain || !data || !scene || reduced) return;
    return store.subscribe((now, before) => {
      if (now.cursor === before.cursor || hidden || !stateRef.current.layers.funds) return;
      const from = before.cursor ?? domain[1];
      const to = now.cursor ?? domain[1];
      if (!(to > from)) return;
      const start = performance.now();
      const flame = playingRef.current;
      const made: Spark[] = [];
      const seen = new Set<string>();
      let rings = 0;
      for (const crossed of flowReplay.crossed(from, to)) {
        const id = data.edgeOfFlow.get(crossed.id);
        // Dust is bait: it never burns like money.
        if (!id || seen.has(id) || scene.edge.get(id)?.layer !== "funds") continue;
        seen.add(id);
        made.push({ kind: "edge", id, start, flame });
        // A wallet money has just reached for the first time, while playing.
        const node = scene.node.get(crossed.to);
        if (flame && node?.first === crossed.time && !seen.has(node.id) && rings < RINGS_PER_MOVE) {
          seen.add(node.id);
          rings++;
          made.push({ kind: "ring", id: node.id, start, flame });
        }
        if (made.length >= SPARKS_PER_MOVE) break;
      }
      spark(made);
    });
  }, [store, domain, data, scene, reduced, hidden, flowReplay, spark]);

  const seek = useCallback(
    (target: number) => {
      if (!domain) return;
      store.getState().setCursor(Math.min(domain[1], Math.max(domain[0], target)));
    },
    [domain, store],
  );

  // Play runs the shared time window when there is one, so a case can be shown from one moment to
  // another; the clock itself still spans the case.
  const run = useMemo((): readonly [number, number] | null => {
    if (!domain || !sharedWindow) return domain;
    const from = Math.max(domain[0], sharedWindow[0]);
    const to = Math.min(domain[1], sharedWindow[1]);
    return to > from ? [from, to] : domain;
  }, [domain, sharedWindow]);

  // Playing runs one pass of the case in REPLAY_MS, measuring each frame on one clock. It reads
  // the cursor from the store, so a move from elsewhere carries on from where it lands.
  useEffect(() => {
    if (!playing || !domain || !elastic || !run) return;
    const stop = elastic.placeOf(run[1]);
    let frame = 0;
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      const current = store.getState().cursor;
      const from = current === null ? domain[1] : Math.min(domain[1], Math.max(domain[0], current));
      // The clock's place moves evenly, faster over a folded wait, where nothing happens.
      const place = elastic.placeOf(from);
      const folded = elastic.breaks.some((wait) => place >= wait.from && place < wait.to);
      const next = place + (Math.max(0, now - last) / REPLAY_MS) * (folded ? BREAK_SPEED : 1);
      last = now;
      seek(next >= stop ? run[1] : elastic.timeAt(next));
      if (next >= stop) {
        setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, domain, elastic, run, store, seek]);

  const toggleLayer = (layer: OperationLayer) =>
    setState((previous) => ({
      ...previous,
      layers: { ...previous.layers, [layer]: !previous.layers[layer] },
    }));

  // Keyboard, as the replay's map has it: 1 to 5 toggle the layers; the stage has the camera's
  // keys, the arrows between wallets, Enter and Escape.
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const layer = operationLayers[Number(event.key) - 1];
    if (layer && !event.ctrlKey && !event.metaKey && !event.altKey && census[layer] > 0) {
      event.preventDefault();
      toggleLayer(layer);
      return;
    }
    stage.onKey(event);
  };

  const legend: LegendItem[] = useMemo(() => {
    if (!data || !scene) return [];
    const tiers = new Set<Standing>();
    for (const { layer, tier } of data.edges) if (layer === "funds" && tier) tiers.add(tier);
    return [
      // A mark and a crowd have the job's colour; the money between them is the ember.
      ...JOB_KEY.filter(({ kind }) => scene.groups.some((group) => group.job === kind)).map(
        ({ kind, token, shape }) => ({ label: JOB_LABEL[kind], token, shape }),
      ),
      ...(state.layers.funds
        ? (["observed", "reported", "derived", "hypothesis"] as const)
            .filter((tier) => tiers.has(tier))
            .map((tier) => ({
              label: TIER_LINK[tier],
              token: TIER_TOKEN[tier],
              shape: tier === "reported" ? ("dashes" as const) : ("line" as const),
            }))
        : []),
      ...(["payer", "signer", "cosigner"] as const)
        .filter((layer) => state.layers[layer] && census[layer] > 0)
        .map((layer) => ({
          label: LAYER_LINK[layer],
          token: ROLE_TOKEN[layer],
          shape: "line" as const,
        })),
      ...(state.layers.dust && census.dust > 0
        ? [{ label: "Dust, not money", token: "mapNode" as const, shape: "dashes" as const }]
        : []),
    ];
  }, [data, scene, census, state.layers]);

  // Only the layers this case has links in; with one there is nothing to choose.
  const available = operationLayers.filter((layer) => census[layer] > 0);
  const [keyOpen, setKeyOpen] = useState(false);

  let status: "loading" | "error" | "empty" | "default";
  let message: ReactNode = null;
  if (error) {
    status = "error";
    message = (
      <p className={styles.message} role="alert">
        {`The case couldn't be read: ${error}`}
      </p>
    );
  } else if (!index) {
    status = "loading";
    message = <p className={styles.message}>Loading the case…</p>;
  } else if (data && data.wallets.length === 0) {
    status = "empty";
    message = <p className={styles.message}>This case has no wallets yet.</p>;
  } else {
    status = "default";
  }

  const tipWallet = tip ? scene?.node.get(tip.id) : undefined;
  const walletCount = scene?.nodes.length ?? 0;
  const linkCount = operationLayers.reduce(
    (sum, layer) => sum + (state.layers[layer] ? census[layer] : 0),
    0,
  );
  // Nothing says when these happened, so the clock can't hide them: the map says how many.
  const undated = useMemo(
    () =>
      scene?.edges.filter(({ layer, first }) => layer === "funds" && first === null).length ?? 0,
    [scene],
  );
  const flowsShown = cursor === null ? (data?.flowCount ?? 0) : flowReplay.shownAt(at);
  const gaps = [
    ...(data && data.reported > 0 ? [reportedWords(data.reported)] : []),
    ...(undated > 0 ? [`${undated} with no date, always shown`] : []),
    ...(trail?.tooMany ? ["too many links to trace: its own are lit"] : []),
  ];

  return (
    // A group, not a landmark: a layout can hold several maps, and the panel names the view.
    // biome-ignore lint/a11y/useSemanticElements: a view, not a form fieldset
    <div
      role="group"
      className={[styles.root, className].filter(Boolean).join(" ")}
      aria-label="Operation map"
      aria-busy={status === "loading"}
      data-state={status}
      data-undated={status === "default" && !domain ? "" : undefined}
      data-testid="operation-map"
    >
      <Toolbar label="Operation map" className={styles.toolbar ?? ""}>
        <ToolbarGroup>
          <IconButton
            icon="info"
            label="Key and counts"
            pressed={keyOpen}
            disabled={status !== "default"}
            onClick={() => setKeyOpen(!keyOpen)}
          />
          <IconButton
            icon="refresh"
            label="Re-layout"
            disabled={walletCount === 0 || asComputed}
            onClick={relayout}
          />
        </ToolbarGroup>
      </Toolbar>

      <div
        ref={stage.container}
        className={styles.stage}
        data-testid="operation-stage"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the canvas is operated by keyboard, as the replay's map is
        tabIndex={0}
        role="application"
        aria-roledescription="operation map"
        aria-label={`Operation map: ${plural(walletCount, "wallet")}, ${plural(linkCount, "link")}. Arrow keys move between wallets, Enter selects a wallet or opens a crowd, 1 to ${operationLayers.length} toggle the layers.`}
        hidden={status !== "default"}
        onKeyDown={onKey}
        onBlur={() => {
          if (hoveredId && !tip) store.getState().hover(null);
        }}
      >
        <canvas ref={stage.linkCanvas} className={styles.canvas} />
        <canvas ref={stage.flowCanvas} className={styles.canvas} />
        <canvas ref={stage.canvas} className={styles.canvas} />
      </div>
      <VisuallyHidden>
        <span ref={stage.spoken} aria-live="polite" />
      </VisuallyHidden>

      {message}

      {status === "default" && (
        <>
          {keyOpen && (
            <div className={styles.about} data-testid="map-about">
              <p className={styles.counts}>
                {plural(walletCount, "wallet")} · {plural(linkCount, "link")}
              </p>
              {cursor !== null && (
                <p className={styles.counts}>
                  {flowsShown} of {plural(data?.flowCount ?? 0, "flow")} by the cursor
                </p>
              )}
              {trail && !trail.tooMany && (
                <p className={styles.counts}>
                  traced back to {plural(trail.back, "wallet")}, on to {plural(trail.on, "wallet")}
                </p>
              )}
              {available.length > 1 && (
                // biome-ignore lint/a11y/useSemanticElements: toggles of the drawing, not a form's fieldset.
                <div role="group" aria-label="Links shown" className={styles.layers}>
                  {available.map((layer) => {
                    const key = operationLayers.indexOf(layer) + 1;
                    return (
                      <button
                        key={layer}
                        type="button"
                        className={styles.layer}
                        aria-pressed={state.layers[layer]}
                        aria-keyshortcuts={String(key)}
                        title={`${LAYER_LABEL[layer]}: ${plural(census[layer], "link")} (${key})`}
                        onClick={() => toggleLayer(layer)}
                      >
                        <kbd className={styles.key}>{key}</kbd>
                        {LAYER_LABEL[layer]}
                      </button>
                    );
                  })}
                </div>
              )}
              {legend.length > 0 && <Legend items={legend} className={styles.legend ?? ""} />}
            </div>
          )}
          {/* Only what the drawing alone would hide: the rest waits in the key (BW-06-50). */}
          {gaps.length > 0 && (
            <p className={styles.gaps} data-testid="map-gaps">
              {gaps.join(" · ")}
            </p>
          )}
          <CameraControls
            actions={stage.camera}
            selection={selectedIds}
            className={styles.camera ?? ""}
          />
          {/* A case with no dated flow has nothing to replay, so no clock and no invented time (BW-08-08). */}
          {domain && (
            <div className={styles.dock}>
              <Scrubber
                domain={domain}
                value={at}
                playing={playing}
                clock={elastic}
                disabled={walletCount === 0}
                onChange={(next) => {
                  // Playing first, so the move it starts with already burns.
                  setPlaying(next.playing);
                  playingRef.current = next.playing;
                  const outside =
                    next.playing && run && (next.value < run[0] || next.value >= run[1]);
                  seek(outside ? run[0] : next.value);
                }}
              />
            </div>
          )}
        </>
      )}

      {tip?.group && (
        <VizTooltip
          x={tip.x}
          y={tip.y}
          rows={[
            { label: "Crowd", value: crowdLabel(tip.group) },
            ...(tip.group.first !== null
              ? [{ label: "First seen", value: day(tip.group.first) }]
              : []),
            { label: "Click", value: "Opens it" },
          ]}
        />
      )}
      {tip && tipWallet && (
        <VizTooltip
          x={tip.x}
          y={tip.y}
          rows={[
            { label: "Wallet", value: tipWallet.label },
            // What the case says of it, beside what its links say.
            ...(tipWallet.part ? [{ label: "In the case", value: tipWallet.part }] : []),
            { label: "Job", value: JOB_LABEL[tipWallet.job.kind] },
            { label: "Rule", value: tipWallet.job.rule },
            ...(tipWallet.first !== null
              ? [{ label: "First seen", value: day(tipWallet.first) }]
              : []),
          ]}
        />
      )}
    </div>
  );
}
