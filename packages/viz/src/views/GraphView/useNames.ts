import { useCallback, useEffect, useRef, useState } from "react";
import type Sigma from "sigma";
import {
  DOT,
  type Dot,
  fitNames,
  type NameCandidate,
  type NameLength,
  namesAt,
  sameNames,
} from "./names";

/** Names are fitted again this long after the view moves, in milliseconds. */
const WAIT = 120;
/** How many dots names keep off at most, so a fit costs the same however large the case. */
const DOTS_MOST = 400;

/** What it reads of the drawn graph. */
interface NamedGraph {
  readonly order: number;
  hasNode(id: string): boolean;
  getNodeAttributes(id: string): {
    x: number;
    y: number;
    size: number;
    label: string;
    brief: string;
  };
}

/**
 * The names the graph writes now (BW-06-48): fitted again when the camera, the panel or
 * the nodes have moved, and at once when what is hovered, selected or shown changes. Give `onDraw` to the stage.
 */
export function useNames({
  order,
  shown,
  hoveredId,
  selected,
  lit,
  places,
  size,
}: {
  /** Every node, the most important first. */
  order: ReadonlyMap<string, number>;
  /** Whether the view shows it now. */
  shown: ((id: string) => boolean) | null;
  hoveredId: string | null;
  selected: ReadonlySet<string>;
  /** The hovered node and its neighbours: only they have names meanwhile. */
  lit: ReadonlySet<string> | null;
  /** Where the nodes are: a new value once they have moved. */
  places: unknown;
  /** The label font's size. */
  size: number;
}) {
  const [names, setNames] = useState<ReadonlyMap<string, NameLength>>(new Map());
  const stage = useRef<{ sigma: Sigma; graph: NamedGraph }>(undefined);
  const view = useRef("");
  const timer = useRef(0);
  const fitted = useRef(false);

  const fit = useCallback(() => {
    if (!stage.current || !shown) return;
    const { sigma, graph } = stage.current;
    const { width, height } = sigma.getDimensions();
    const { ratio } = sigma.getCamera().getState();
    const candidates: NameCandidate[] = [];
    const add = (id: string, must: boolean) => {
      if (!graph.hasNode(id)) return;
      const node = graph.getNodeAttributes(id);
      if (!node.label) return;
      const { x, y } = sigma.graphToViewport(node);
      if (x < 0 || y < 0 || x > width || y > height) return;
      const r = sigma.scaleSize(node.size);
      candidates.push({ id, x, y, r, label: node.label, brief: node.brief, must });
    };
    const first = new Set(hoveredId === null ? selected : [hoveredId, ...selected]);
    for (const id of first) if (shown(id)) add(id, true);
    const most = candidates.length + namesAt(ratio);
    for (const id of order.keys()) {
      if (candidates.length >= most) break;
      if (!first.has(id) && (lit === null || lit.has(id)) && shown(id)) add(id, false);
    }
    // The busiest nodes are the largest, so the first small one ends the dots to keep off.
    const dots: Dot[] = [];
    for (const id of order.keys()) {
      if (dots.length >= DOTS_MOST) break;
      if (!graph.hasNode(id) || !shown(id)) continue;
      const node = graph.getNodeAttributes(id);
      const r = sigma.scaleSize(node.size);
      if (r < DOT) break;
      dots.push({ id, ...sigma.graphToViewport(node), r });
    }
    const next = fitNames(candidates, { ratio, size, dots });
    setNames((now) => (sameNames(now, next) ? now : next));
  }, [order, shown, hoveredId, selected, lit, size]);
  const latest = useRef(fit);
  latest.current = fit;
  useEffect(fit, [fit]);
  // Nodes that moved have still to be drawn: the next frame fits their names.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `places` is what it waits for.
  useEffect(() => {
    view.current = "";
  }, [places]);
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      // Mounted again, it has to be able to wait again.
      timer.current = 0;
      view.current = "";
      fitted.current = false;
    },
    [],
  );

  const onDraw = useCallback((sigma: Sigma, graph: NamedGraph) => {
    stage.current = { sigma, graph };
    // Two places on screen tell of the camera, the panel and the graph's own extent, which grows
    // as a large case's nodes arrive.
    const [a, b] = [sigma.graphToViewport({ x: 0, y: 0 }), sigma.graphToViewport({ x: 1, y: 1 })];
    const now = [graph.order, a.x, a.y, b.x, b.y].join();
    if (now === view.current) return;
    view.current = now;
    // The first names come with the first frame: on a slow machine a wait would end long after it.
    if (!fitted.current && graph.order > 0) {
      fitted.current = true;
      latest.current();
      return;
    }
    if (timer.current) return;
    timer.current = window.setTimeout(() => {
      timer.current = 0;
      latest.current();
    }, WAIT);
  }, []);
  return { names, onDraw };
}
