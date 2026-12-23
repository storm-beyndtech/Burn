import { probe } from "./probe";
import "@burn/tokens/fonts.css";
import "@burn/tokens/tokens.css";
import { type CaseIndex, NodeKind, restoreIndex } from "@burn/case-model";
import { sigmaSkin, ThemeProvider, useTheme } from "@burn/themes";
import {
  createSelectionStore,
  defaultGraphViewState,
  defaultOperationMapState,
  GraphView,
  type GraphViewState,
  OperationMap,
  type OperationMapState,
} from "@burn/viz";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { DESK, type PerfMessage, type PerfView } from "./case";
import styles from "./perf.module.css";

/**
 * BW-06-14, BW-06-16: the perf harness's page. It mounts one view, the graph or the map, on the
 * case perf.worker.ts builds, and lets e2e/perf drive it through `window.burnPerf`: reopen the view
 * with its layout from cache, open the local graph two rings out, change a filter. Each returns
 * the moment it acted, so the spec can time the first paint after it (probe.ts).
 */

/** What the page lets the spec do. Each action returns `performance.now()` as it acted. */
export interface PerfPage {
  view: PerfView;
  /** Nodes or wallets the case holds, and how many have a position. */
  counts(): { nodes: number; edges: number; placed: number };
  /** Mounts the view again from its state: the layout comes from cache. */
  reopen(): number;
  /** The graph's local view, two rings out from the best-connected node. */
  local(): number;
  /** Back to the global graph, with nothing selected. */
  global(): number;
  /** The graph without its transactions (a filter change), or with them again. */
  filter(on: boolean): number;
  /** The next theme on screen: the view recolours in place. */
  theme(): number;
  /** The clock before the case's first moment, so Play runs the whole case. */
  rewind(): number;
  /** Where the clock is: null for the whole case. */
  cursor(): number | null;
  /** Selects the case's hub, for the camera keys to find, or clears the selection. */
  hub(on: boolean): void;
  /** Remembers where the graph's nodes are, for `moved`. */
  mark(): void;
  /** How many of the graph's nodes have moved since `mark`: a pan moves none. */
  moved(): number;
}

declare global {
  interface Window {
    burnPerf: typeof probe & { page?: PerfPage };
  }
}
window.burnPerf = probe;

const asked = new URLSearchParams(location.search);
const view: PerfView = asked.get("view") === "map" ? "map" : "graph";

function Harness() {
  const [loaded, setLoaded] = useState<{ index: CaseIndex; hub: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [graphState, setGraphState] = useState<GraphViewState>(defaultGraphViewState);
  const [mapState, setMapState] = useState<OperationMapState>(defaultOperationMapState);
  const [mount, setMount] = useState(0);
  const store = useMemo(() => createSelectionStore(), []);
  const { theme, themes, setTheme } = useTheme();
  const nextTheme = useRef(() => {});
  nextTheme.current = () => {
    const at = themes.findIndex(({ id }) => id === theme.id);
    const next = themes[(at + 1) % themes.length];
    if (next) setTheme(next.id);
  };
  const skin = useMemo(() => sigmaSkin(theme), [theme]);
  const places = useRef(graphState.positions);
  places.current = graphState.positions;
  const marked = useRef(graphState.positions);
  const placed = useRef(0);
  placed.current = Object.keys(view === "graph" ? graphState.positions : mapState.positions).length;

  useEffect(() => {
    const worker = new Worker(new URL("./perf.worker.ts", import.meta.url), {
      type: "module",
      name: asked.get("case") === DESK ? DESK : view,
    });
    worker.addEventListener("message", (event: MessageEvent<PerfMessage>) => {
      if (event.data.type === "loaded") {
        setLoaded({ index: restoreIndex(event.data.snapshot), hub: event.data.hub });
      } else setError(event.data.message);
      worker.terminate();
    });
    return () => worker.terminate();
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const { index, hub } = loaded;
    window.burnPerf.page = {
      view,
      counts: () => ({ nodes: index.graph.order, edges: index.graph.size, placed: placed.current }),
      reopen() {
        const at = performance.now();
        setMount((count) => count + 1);
        return at;
      },
      local() {
        const at = performance.now();
        store.getState().select([hub]);
        setGraphState((previous) => ({ ...previous, mode: "local", depth: 2 }));
        return at;
      },
      global() {
        const at = performance.now();
        store.getState().clearSelection();
        setGraphState((previous) => ({ ...previous, mode: "global" }));
        return at;
      },
      theme() {
        const at = performance.now();
        nextTheme.current();
        return at;
      },
      cursor: () => store.getState().cursor,
      hub: (on) => (on ? store.getState().select([hub]) : store.getState().clearSelection()),
      mark() {
        marked.current = places.current;
      },
      moved() {
        const before = marked.current;
        return Object.entries(places.current).filter(([id, { x, y }]) => {
          return before[id]?.x !== x || before[id]?.y !== y;
        }).length;
      },
      rewind() {
        const at = performance.now();
        store.getState().setCursor(0);
        return at;
      },
      filter(on) {
        const at = performance.now();
        const kinds = on ? NodeKind.options.filter((kind) => kind !== "tx") : null;
        setGraphState((previous) => ({
          ...previous,
          filters: { ...previous.filters, nodeKinds: kinds },
        }));
        return at;
      },
    };
  }, [loaded, store]);

  const index = loaded?.index ?? null;
  return (
    <main className={styles.page} data-view={view}>
      {view === "graph" ? (
        <GraphView
          key={mount}
          index={index}
          error={error}
          skin={skin}
          state={graphState}
          onStateChange={setGraphState}
          store={store}
        />
      ) : (
        <OperationMap
          key={mount}
          index={index}
          error={error}
          skin={skin}
          state={mapState}
          onStateChange={setMapState}
          store={store}
        />
      )}
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("The perf page's root is missing.");
createRoot(root).render(
  <ThemeProvider>
    <Harness />
  </ThemeProvider>,
);
