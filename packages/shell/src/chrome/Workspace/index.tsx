import "dockview-react/dist/styles/dockview.css";
import type { IconName } from "@burn/icons";
import { dockviewTheme } from "@burn/themes";
import { IconButton, Text } from "@burn/ui";
import {
  type AddPanelOptions,
  type DockviewApi,
  type DockviewGroupPanel,
  DockviewReact,
  type DockviewReadyEvent,
  type IDockviewHeaderActionsProps,
  type IDockviewPanelProps,
  type SerializedDockview,
} from "dockview-react";
import {
  type ComponentType,
  createContext,
  type FunctionComponent,
  type RefObject,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  type ArrangedView,
  type Arrangement,
  defaultArrangement,
} from "../../layout/default-arrangement";
import { bindEdgeToggles } from "../../layout/edge-toggles";
import { useMobileLayout } from "../../layout/mobile";
import { PlaceholderView } from "../../layout/PlaceholderView";
import {
  createViewsRegistry,
  type ViewEntry,
  type ViewPlacement,
  type ViewProps,
  type ViewsRegistry,
} from "../../registries/views";
import styles from "./Workspace.module.css";

const placeholderIcons: Record<string, IconName> = {
  map: "flow",
  graph: "graph",
  proof: "receipt",
  campaign: "token",
  waterfall: "agent",
  timeline: "timeline",
  inspector: "info",
};

/**
 * A placeholder entry for every view an arrangement opens. The app swaps in the real views it has
 * (BW-06-19); the rest stay placeholders until their milestones. Each registers like any other
 * view, so the Workspace renders nothing outside the registry.
 */
export function placeholderViews(arrangement: Arrangement): ViewEntry[] {
  const placed: [ViewPlacement, readonly ArrangedView[]][] = [
    ["left", arrangement.left.views],
    ["centre", arrangement.centre],
    ["below", arrangement.below.views],
    ["right", arrangement.right.views],
  ];
  return placed.flatMap(([defaultPlacement, views]) =>
    views.map((view) => ({
      id: view.id,
      title: view.title,
      icon: placeholderIcons[view.id] ?? "info",
      component: ({ panelId }) => <PlaceholderView id={panelId} />,
      defaultPlacement,
      singleton: true,
      renderer: "onlyWhenVisible",
      stateKey: view.id,
    })),
  );
}

/** One view in its dockview panel, told whether its tab is in front. */
function Panel({
  api,
  view: View,
  stateKey,
}: {
  api: IDockviewPanelProps["api"];
  view: ComponentType<ViewProps>;
  stateKey: string;
}) {
  const [visible, setVisible] = useState(api.isVisible);
  useEffect(() => {
    setVisible(api.isVisible);
    const listener = api.onDidVisibilityChange(({ isVisible }) => setVisible(isVisible));
    return () => listener.dispose();
  }, [api]);
  return <View panelId={api.id} stateKey={stateKey} visible={visible} />;
}

/** The dockview component table: one renderer per registered view, keyed by view id. */
function componentsFor(views: readonly ViewEntry[]) {
  const table: Record<string, FunctionComponent<IDockviewPanelProps>> = {};
  for (const { id, component, stateKey } of views) {
    table[id] = ({ api }) => <Panel api={api} view={component} stateKey={stateKey} />;
  }
  return table;
}

function Empty() {
  return (
    <div className={styles.empty} data-testid="workspace-empty">
      <Text size="sm" tone="faint">
        No views open
      </Text>
    </div>
  );
}

/** Whether something is selected for the right side to show. */
const DetailContext = createContext(false);

/**
 * What a group in the grid can do with its room: fill the window and come back, and, for the
 * group under the centre, open from a strip to its full lanes (BW-06-39).
 */
function GroupActions({ api, containerApi, panels }: IDockviewHeaderActionsProps) {
  const [full, setFull] = useState(api.isMaximized());
  const [height, setHeight] = useState(api.height);
  const [inGrid, setInGrid] = useState(api.location.type === "grid");
  useEffect(() => {
    setInGrid(api.location.type === "grid");
    setHeight(api.height);
    const listeners = [
      containerApi.onDidMaximizedGroupChange(() => setFull(api.isMaximized())),
      api.onDidDimensionsChange((next) => setHeight(next.height)),
      api.onDidLocationChange(({ location }) => setInGrid(location.type === "grid")),
    ];
    return () => {
      for (const listener of listeners) listener.dispose();
    };
  }, [api, containerApi]);
  const mobile = useMobileLayout();
  const hid = useRef<(typeof edges)[number][]>([]);
  const detail = useContext(DetailContext);
  if (!inGrid || mobile) return null;
  const { views, initialHeight, expandedHeight } = defaultArrangement.below;
  const below = panels.some((panel) => views.some((view) => view.id === panel.id));
  const open = height > (initialHeight + expandedHeight) / 2;
  const fill = () => {
    if (full) {
      containerApi.exitMaximizedGroup();
      for (const edge of hid.current)
        if (edge !== "right" || detail) containerApi.setEdgeGroupVisible(edge, true);
      hid.current = [];
      return;
    }
    const [panel] = panels;
    if (!panel) return;
    containerApi.maximizeGroup(panel);
    // Only the side groups it hid come back: one the analyst had closed stays closed.
    hid.current = edges.filter((edge) => containerApi.isEdgeGroupVisible(edge));
    for (const edge of hid.current) containerApi.setEdgeGroupVisible(edge, false);
  };
  return (
    <div className={styles.actions}>
      {below && !full && (
        <IconButton
          size="sm"
          icon={open ? "move-down" : "move-up"}
          label={open ? "Shrink" : "Expand"}
          onClick={() => api.setSize({ height: open ? initialHeight : expandedHeight })}
        />
      )}
      <IconButton
        size="sm"
        icon={full ? "restore" : "maximise"}
        label={full ? "Exit full screen" : "Full screen"}
        onClick={fill}
      />
    </div>
  );
}

/** Adds views as tabs of one group; the first view creates the group where `position` says. */
function addStack(
  api: DockviewApi,
  registry: ViewsRegistry,
  arranged: readonly ArrangedView[],
  position?: AddPanelOptions["position"],
  initialHeight?: number,
): DockviewGroupPanel | undefined {
  // A view the registry doesn't hold has nothing to render it, so the arrangement skips it.
  const views = arranged.flatMap((view) => {
    const entry = registry.get(view.id);
    return entry ? [{ ...view, renderer: entry.renderer }] : [];
  });
  const [first, ...rest] = views;
  if (!first) return undefined;
  const panel = api.addPanel({
    id: first.id,
    title: first.title,
    component: first.id,
    renderer: first.renderer,
    ...(position && { position }),
    // dockview keeps a group at least 100px tall unless told less.
    ...(initialHeight !== undefined && { initialHeight, minimumHeight: initialHeight }),
  });
  for (const view of rest) {
    api.addPanel({
      id: view.id,
      title: view.title,
      component: view.id,
      renderer: view.renderer,
      position: { referenceGroup: panel.group },
      inactive: true,
    });
  }
  return panel.group;
}

/** Opens an arrangement in an empty dockview instance: the centre first, then the edge groups around it. */
export function applyArrangement(
  api: DockviewApi,
  arrangement: Arrangement,
  registry: ViewsRegistry,
) {
  const centre = addStack(api, registry, arrangement.centre);
  if (centre) {
    const { views, initialHeight } = arrangement.below;
    const below = { referenceGroup: centre, direction: "below" } as const;
    addStack(api, registry, views, below, initialHeight);
  }
  for (const position of ["left", "right"] as const) {
    const { views, ...edge } = arrangement[position];
    // A side with nothing on it isn't there: no strip, no empty panel.
    if (!views.some(({ id }) => registry.get(id))) continue;
    const { id } = api.addEdgeGroup(position, edge);
    const group = addStack(api, registry, views, { referenceGroup: id });
    if (position === "left" || !group) continue;
    // The right side is one pane, as the replay's drawer: no tab strip, and nothing docks in it.
    group.header.hidden = true;
    group.locked = "no-drop-target";
    api.setEdgeGroupVisible(position, false);
  }
  centre?.activePanel?.api.setActive();
}

const edges = ["left", "right"] as const;

/**
 * BW-02-10: folds every visible view into one group as tabs and hides the edge groups.
 * Returns the arrangement it replaced, for `leaveMobile`. Views in a hidden edge group stay there.
 */
export function enterMobile(api: DockviewApi): SerializedDockview {
  const saved = api.toJSON();
  const active = api.activePanel;
  const hidden = new Set(
    edges.filter((edge) => !api.isEdgeGroupVisible(edge)).map((edge) => api.getEdgeGroup(edge)?.id),
  );
  const inGrid = (group: DockviewGroupPanel) => group.api.location.type === "grid";
  const target =
    (active && inGrid(active.group) ? active.group : api.groups.find(inGrid)) ?? api.addGroup();
  for (const panel of api.panels) {
    if (panel.group === target || hidden.has(panel.group.api.id)) continue;
    panel.api.moveTo({ group: target, position: "center", skipSetActive: true });
  }
  for (const edge of edges) api.setEdgeGroupVisible(edge, false);
  active?.api.setActive();
  return saved;
}

/** Puts back the arrangement `enterMobile` replaced. The views are reused, so none remounts. */
export function leaveMobile(api: DockviewApi, saved: SerializedDockview) {
  api.fromJSON(saved, { reuseExistingPanels: true });
}

/** Brings the layout in line with the width; `desktop` holds the arrangement while mobile. */
function fitLayout(
  api: DockviewApi,
  mobile: boolean,
  desktop: RefObject<SerializedDockview | undefined>,
) {
  if (mobile && !desktop.current) desktop.current = enterMobile(api);
  else if (!mobile && desktop.current) {
    leaveMobile(api, desktop.current);
    desktop.current = undefined;
  }
}

/**
 * Shows what is selected, or puts it away. On a phone there are no sides: it joins the one group as
 * a tab while there is something to show.
 */
export function showDetail(api: DockviewApi, shown: boolean, mobile: boolean) {
  if (!mobile) {
    if (api.isEdgeGroupVisible("right") !== shown) api.setEdgeGroupVisible("right", shown);
    return;
  }
  const side = api.groups.find((group) => group.id === api.getEdgeGroup("right")?.id);
  const target = api.groups.find((group) => group.api.location.type === "grid");
  if (!side || !target) return;
  for (const { id } of defaultArrangement.right.views) {
    const panel = api.getPanel(id);
    const to = shown ? target : side;
    if (panel && panel.group !== to)
      panel.api.moveTo({ group: to, position: "center", skipSetActive: shown });
  }
}

const placeholders = createViewsRegistry(placeholderViews(defaultArrangement));

export interface WorkspaceProps {
  /** The views to render. Defaults to a placeholder for each view in the default arrangement. */
  views?: ViewsRegistry;
  /** Something is selected: the right side shows it. Without it the right side isn't there. */
  detail?: boolean;
}

/** The one dockview instance between the bars. Every view lives in its layout tree. */
export function Workspace({ views = placeholders, detail = false }: WorkspaceProps) {
  const registered = useSyncExternalStore(views.subscribe, views.list);
  const components = useMemo(() => componentsFor(registered), [registered]);
  const mobile = useMobileLayout();
  const dock = useRef<DockviewApi>(undefined);
  const desktop = useRef<SerializedDockview>(undefined);
  // The toggles bind in onReady, together with the arrangement, so no key press falls between them.
  const unbind = useRef<() => void>(undefined);
  useEffect(() => () => unbind.current?.(), []);
  // Ctrl+Alt+B puts the right side away, and it stays away while things are picked, until the keys
  // bring it back.
  const [away, setAway] = useState(false);
  const wanted = useRef({ detail, away });
  wanted.current = { detail, away };
  useEffect(() => {
    if (!dock.current) return;
    fitLayout(dock.current, mobile, desktop);
    showDetail(dock.current, detail && !away, mobile);
  }, [mobile, detail, away]);
  const onReady = ({ api }: DockviewReadyEvent) => {
    applyArrangement(api, defaultArrangement, views);
    dock.current = api;
    fitLayout(api, mobile, desktop);
    unbind.current?.();
    showDetail(api, wanted.current.detail && !wanted.current.away, mobile);
    unbind.current = bindEdgeToggles({
      isEdgeGroupVisible: (position) => api.isEdgeGroupVisible(position),
      setEdgeGroupVisible: (position, visible) => {
        if (position === "left") api.setEdgeGroupVisible(position, visible);
        // Nothing selected, nothing to show: the keys never open an empty pane.
        else if (wanted.current.detail) setAway(!visible);
      },
    });
  };
  return (
    <main className={styles.root} data-testid="workspace">
      <DetailContext.Provider value={detail}>
        <DockviewReact
          components={components}
          rightHeaderActionsComponent={GroupActions}
          watermarkComponent={Empty}
          theme={dockviewTheme}
          onReady={onReady}
        />
      </DetailContext.Provider>
    </main>
  );
}
