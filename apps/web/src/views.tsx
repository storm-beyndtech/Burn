import {
  createViewsRegistry,
  defaultArrangement,
  Inspector,
  placeholderViews,
  useViewState,
  type ViewEntry,
  type ViewProps,
  type ViewsRegistry,
} from "@burn/shell";
import { sigmaSkin, useTheme } from "@burn/themes";
import {
  CampaignView,
  defaultCampaignViewState,
  defaultGraphViewState,
  defaultOperationMapState,
  defaultProofViewState,
  GraphView,
  OperationMap,
  ProofView,
  TimelineView,
} from "@burn/viz";
import { type ComponentType, createContext, useContext, useMemo } from "react";
import type { LoadedCase } from "./case";

/** The open case as the views see it: loading, loaded, or why it couldn't be read. */
export type CaseState =
  | { status: "loading" }
  | ({ status: "ready" } & LoadedCase)
  | { status: "error"; message: string };

export const CaseContext = createContext<CaseState>({ status: "loading" });

/** What every view takes from the open case: its index, or null while it loads, and any error. */
function useCase() {
  const open = useContext(CaseContext);
  return {
    index: open.status === "ready" ? open.index : null,
    runs: open.status === "ready" ? open.runs : undefined,
    error: open.status === "error" ? open.message : null,
    start: open.status === "ready" ? open.start : null,
  };
}

/** The sigma skin for the theme on screen: a new theme recolours the canvases in place. */
function useSkin() {
  const { theme } = useTheme();
  return useMemo(() => sigmaSkin(theme), [theme]);
}

/** A case that says how it opens is a graph of its own, so it starts from that and not from empty. */
function GraphPanel(props: ViewProps) {
  const { start } = useCase();
  return <CaseGraph key={start ? "start" : "default"} {...props} />;
}

function CaseGraph({ stateKey, visible }: ViewProps) {
  const { index, error, start } = useCase();
  const [state, setState] = useViewState(stateKey, start?.graph ?? defaultGraphViewState);
  return (
    <GraphView
      index={index}
      error={error}
      skin={useSkin()}
      state={state}
      onStateChange={setState}
      hidden={!visible}
    />
  );
}

function MapPanel({ stateKey, visible }: ViewProps) {
  const { index, error } = useCase();
  const [state, setState] = useViewState(stateKey, defaultOperationMapState);
  return (
    <OperationMap
      index={index}
      error={error}
      skin={useSkin()}
      state={state}
      onStateChange={setState}
      hidden={!visible}
    />
  );
}

function ProofPanel({ stateKey }: ViewProps) {
  const { index, error } = useCase();
  const [state, setState] = useViewState(stateKey, defaultProofViewState);
  return <ProofView index={index} error={error} state={state} onStateChange={setState} />;
}

function CampaignPanel({ stateKey }: ViewProps) {
  const { index, error } = useCase();
  const [state, setState] = useViewState(stateKey, defaultCampaignViewState);
  return <CampaignView index={index} error={error} state={state} onStateChange={setState} />;
}

function TimelinePanel(_: ViewProps) {
  const { index, runs, error } = useCase();
  return <TimelineView index={index} error={error} {...(runs && { runs })} />;
}

function InspectorPanel(_: ViewProps) {
  const { index, error } = useCase();
  return <Inspector index={index} error={error} />;
}

/** The views BW-06-19 and BW-09-07 put in the default arrangement's slots. The selection store is the session's. */
const real: Record<string, ComponentType<ViewProps>> = {
  campaign: CampaignPanel,
  graph: GraphPanel,
  inspector: InspectorPanel,
  map: MapPanel,
  proof: ProofPanel,
  timeline: TimelinePanel,
};

/**
 * The app's views: the graph, the map, the proof, the campaign, the timeline and the Inspector in
 * their slots, and a placeholder for each view still to come. The two canvases stay mounted while their tab is hidden, and rest there.
 */
export function caseViews(): ViewsRegistry {
  return createViewsRegistry(
    placeholderViews(defaultArrangement).map((entry): ViewEntry => {
      const component = real[entry.id];
      if (!component) return entry;
      return {
        ...entry,
        component,
        renderer: entry.id === "graph" || entry.id === "map" ? "always" : "onlyWhenVisible",
      };
    }),
  );
}
