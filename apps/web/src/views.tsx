import {
  createViewsRegistry,
  defaultArrangement,
  Entities,
  Explorer,
  Frame,
  Inspector,
  type ItemViewer,
  type ItemViewProps,
  type OpenableItem,
  placeholderViews,
  Runs,
  Search,
  useItems,
  useViewState,
  type ViewEntry,
  type ViewProps,
  type ViewsRegistry,
  type WindowControls,
} from "@burn/shell";
import { sigmaSkin, useTheme } from "@burn/themes";
import { LoadingState } from "@burn/ui";
import type { ViewerProps } from "@burn/viewers";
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
import {
  type ComponentType,
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useMemo,
} from "react";
import type { LoadedCase } from "./case";
import styles from "./views.module.css";

/** The open case as the views see it: loading, loaded, or why it couldn't be read. */
export type CaseState =
  | { status: "loading" }
  | ({ status: "ready" } & LoadedCase)
  | { status: "error"; message: string };

export const CaseContext = createContext<CaseState>({ status: "loading" });

/** What every view takes from the open case: its files and index, or null while it loads, and any error. */
function useCase() {
  const open = useContext(CaseContext);
  return {
    source: open.status === "ready" ? open.source : null,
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

/** Opens a file of the case, at a line when there is one. */
function useOpenFile() {
  const { open } = useItems();
  return useCallback(
    (file: string, line?: number) =>
      open({
        type: "file",
        id: file,
        title: file.slice(file.lastIndexOf("/") + 1),
        ...(line !== undefined && { line }),
      }),
    [open],
  );
}

/** The case's files. One picked opens beside the map, in the viewer that reads it. */
function ExplorerPanel({ stateKey }: ViewProps) {
  const { source, error } = useCase();
  const { open, shown } = useItems();
  return (
    <Explorer
      source={source}
      error={error}
      stateKey={stateKey}
      {...(shown?.type === "file" && { shown: shown.id })}
      onOpen={open}
    />
  );
}

/** Words in any file. A compressed one is searched as what is inside it, as its viewer shows it. */
function SearchPanel({ stateKey }: ViewProps) {
  const { source, error } = useCase();
  const { open } = useItems();
  const readable = useMemo(
    () =>
      source && {
        list: () => source.list(),
        watch: source.watch.bind(source),
        read: async (path: string) => {
          const bytes = await source.read(path);
          if (!/\.gz$/i.test(path)) return bytes;
          return (await import("@burn/viewers")).gunzip(bytes);
        },
      },
    [source],
  );
  return <Search source={readable} error={error} stateKey={stateKey} onOpen={open} />;
}

/** What the case has on the chain, to pick from; a name it lacks opens where it is written. */
function EntitiesPanel({ stateKey }: ViewProps) {
  const { index, error } = useCase();
  const openFile = useOpenFile();
  return <Entities index={index} error={error} stateKey={stateKey} onOpenFile={openFile} />;
}

/** Loaded with the first file opened: the viewers bring the text editor. */
const FileViewer = lazy(async () => {
  const { viewers } = await import("@burn/viewers");
  return {
    default: function FileViewer(props: ViewerProps) {
      const View = viewers.find((viewer) => viewer.canOpen(props.item))?.component;
      return View ? <View {...props} /> : null;
    },
  };
});

function FilePanel({ item }: ItemViewProps) {
  const { source, index } = useCase();
  const { open } = useItems();
  const select = useSelection((state) => state.select);
  const read = useMemo(() => source && ((path: string) => source.read(path)), [source]);
  // A file's links open another file, or pick what the case's graph has.
  const follow = useCallback(
    (next: Parameters<ViewerProps["onOpen"]>[0]) =>
      next.type === "node" ? select([next.id]) : open(next),
    [select, open],
  );
  const waiting = <LoadingState rows={6} label="Loading the file" />;
  if (!read) return waiting;
  return (
    <Suspense fallback={waiting}>
      <FileViewer item={item} index={index} read={read} onOpen={follow} />
    </Suspense>
  );
}

/** One tab for every file: which viewer reads it is the viewers' to say, once they are loaded. */
const itemViewers: readonly ItemViewer[] = [
  { viewerId: "file", canOpen: ({ type }) => type === "file", component: FilePanel },
];

/** Loaded with the first call picked: it brings the text editor, which nothing else here needs yet. */
const AgentCallViewer = lazy(() =>
  import("@burn/viewers").then((viewers) => ({ default: viewers.AgentCallViewer })),
);

/** What is selected: a call of an agent, which isn't in the index (ADR-021), or anything that is. */
function InspectorPanel(_: ViewProps) {
  const { index, runs, error } = useCase();
  const picked = useSelection((state) => state.selectedIds.at(-1));
  const close = useSelection((state) => state.clearSelection);
  const openFile = useOpenFile();
  const call = useMemo(() => runs?.find((each) => callNode(each) === picked), [runs, picked]);
  if (call)
    return (
      <Suspense fallback={<LoadingState rows={6} label="Loading the call" />}>
        <AgentCallViewer call={call} onClose={close} />
      </Suspense>
    );
  return <Inspector index={index} error={error} onOpenFile={openFile} />;
}

/** The agents' calls: added up at the side, and over time beside it. No calls, no side. */
function WaterfallPanel(_: ViewProps) {
  const { runs, error } = useCase();
  const waterfall = <WaterfallView runs={runs ?? null} error={error} />;
  if (!runs || runs.length === 0) return waterfall;
  return (
    <div className={styles.agents}>
      <div className={styles.runs}>
        <Runs runs={runs} error={error} />
      </div>
      <div className={styles.waterfall}>{waterfall}</div>
    </div>
  );
}

/** The views BW-06-19, BW-09-07 and BW-10-08 put in the default arrangement's slots. The selection store is the session's. */
const real: Record<string, ComponentType<ViewProps>> = {
  campaign: CampaignPanel,
  entities: EntitiesPanel,
  explorer: ExplorerPanel,
  graph: GraphPanel,
  inspector: InspectorPanel,
  map: MapPanel,
  proof: ProofPanel,
  search: SearchPanel,
  timeline: TimelinePanel,
  waterfall: WaterfallPanel,
};

/**
 * The app's views: the graph, the map, the proof, the campaign, the agents, the timeline and the
 * Inspector in their slots. A view still to come has no slot: nothing unfinished is on screen. The two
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

const readerItem = { type: "reader", id: "Read a wallet", title: "read a wallet" };

/** What the case's own first note calls it. A note without a title has only its file's name. */
function caseTitle(index: LoadedCase["index"] | null): string | undefined {
  const about = "note:00_CASE.md";
  const label = index?.graph.hasNode(about) ? index.graph.getNodeAttributes(about).label : "";
  return label === "" || label === "00_CASE" ? undefined : label;
}

/** The frame on the open case: its right side is there while something the case holds is picked. */
export function CaseFrame({
  views,
  name = "sample",
  called,
  onOpenCase,
  reader,
  controls,
}: {
  views: ViewsRegistry;
  /** What the case's layout is kept under. */
  name?: string;
  /** What to call a case whose own first note doesn't say. */
  called?: string;
  onOpenCase?: () => void;
  /** What reads a wallet off the chain, in a tab beside the views. */
  reader?: ComponentType<ItemViewProps>;
  controls?: WindowControls;
}) {
  const { index, runs, source } = useCase();
  const picked = useSelection((state) => state.selectedIds.at(-1));
  const detail =
    picked !== undefined &&
    (index?.graph.hasNode(picked) || runs?.some((call) => callNode(call) === picked) || false);
  const title = useMemo(() => caseTitle(index), [index]) ?? called;
  const viewers = useMemo(
    () =>
      reader
        ? [
            ...itemViewers,
            {
              viewerId: "reader",
              canOpen: ({ type }: OpenableItem) => type === readerItem.type,
              component: reader,
            },
          ]
        : itemViewers,
    [reader],
  );
  return (
    <Frame
      views={views}
      viewers={viewers}
      {...(reader && { reader: readerItem })}
      detail={detail}
      name={name}
      files={source}
      {...(title !== undefined && { title })}
      {...(onOpenCase && { onOpenCase })}
      {...(controls && { controls })}
    />
  );
}
