import {
  createViewsRegistry,
  defaultArrangement,
  Inspector,
  placeholderViews,
  Runs,
  useViewState,
  type ViewEntry,
  type ViewProps,
  type ViewsRegistry,
} from "@burn/shell";
import { sigmaSkin, useTheme } from "@burn/themes";
import { LoadingState } from "@burn/ui";
import {
  CampaignView,
  callNode,
  defaultCampaignViewState,
  defaultGraphViewState,
  defaultOperationMapState,
  defaultProofViewState,
  GraphView,
  OperationMap,
  ProofView,
  TimelineView,
  useSelection,
  WaterfallView,
} from "@burn/viz";
import { type ComponentType, createContext, lazy, Suspense, useContext, useMemo } from "react";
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
  };
}

/** The sigma skin for the theme on screen: a new theme recolours the canvases in place. */
function useSkin() {
  const { theme } = useTheme();
  return useMemo(() => sigmaSkin(theme), [theme]);
}

function GraphPanel({ stateKey, visible }: ViewProps) {
  const { index, error } = useCase();
  const [state, setState] = useViewState(stateKey, defaultGraphViewState);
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

/** Loaded with the first call picked: it brings the text editor, which nothing else here needs yet. */
const AgentCallViewer = lazy(() =>
  import("@burn/viewers").then((viewers) => ({ default: viewers.AgentCallViewer })),
);

/** What is selected: a call of an agent, which isn't in the index (ADR-021), or anything that is. */
function InspectorPanel(_: ViewProps) {
  const { index, runs, error } = useCase();
  const picked = useSelection((state) => state.selectedIds.at(-1));
  const call = useMemo(() => runs?.find((each) => callNode(each) === picked), [runs, picked]);
  if (call)
    return (
      <Suspense fallback={<LoadingState rows={6} label="Loading the call" />}>
        <AgentCallViewer call={call} />
      </Suspense>
    );
  return <Inspector index={index} error={error} />;
}

function RunsPanel(_: ViewProps) {
  const { runs, error } = useCase();
  return <Runs runs={runs ?? null} error={error} />;
}

function WaterfallPanel(_: ViewProps) {
  const { runs, error } = useCase();
  return <WaterfallView runs={runs ?? null} error={error} />;
}

/** The views BW-06-19, BW-09-07 and BW-10-08 put in the default arrangement's slots. The selection store is the session's. */
const real: Record<string, ComponentType<ViewProps>> = {
  campaign: CampaignPanel,
  graph: GraphPanel,
  inspector: InspectorPanel,
  map: MapPanel,
  proof: ProofPanel,
  runs: RunsPanel,
  timeline: TimelinePanel,
  waterfall: WaterfallPanel,
};

/**
 * The app's views: the graph, the map, the proof, the campaign, the agents' waterfall and Runs, the
 * timeline and the Inspector in their slots, and a placeholder for each view still to come. The two
 * canvases stay mounted while their tab is hidden, and rest there.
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
