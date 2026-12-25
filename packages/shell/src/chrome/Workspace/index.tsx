import "dockview-react/dist/styles/dockview.css";
import type { IconName } from "@burn/icons";
import { dockviewTheme } from "@burn/themes";
import { IconButton, Text } from "@burn/ui";
import {
  type AddPanelOptions,
  type DockviewApi,
  DockviewDefaultTab,
  type DockviewGroupPanel,
  DockviewReact,
  type DockviewReadyEvent,
  type IDockviewHeaderActionsProps,
  type IDockviewPanelHeaderProps,
  type IDockviewPanelProps,
  type SerializedDockview,
} from "dockview-react";
import {
  type ComponentType,
  createContext,
  type FunctionComponent,
  type MouseEvent,
  type RefObject,
  useCallback,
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
import { bindEdgeToggles, type EdgePosition } from "../../layout/edge-toggles";
import { useMobileLayout } from "../../layout/mobile";
import { PlaceholderView } from "../../layout/PlaceholderView";
import {
  createOpenersRegistry,
  type ItemTabParams,
  type OpenableItem,
  type Opener,
  openItem,
} from "../../registries/openers";
import {
  createViewsRegistry,
  type ViewEntry,
  type ViewPlacement,
  type ViewProps,
  type ViewsRegistry,
} from "../../registries/views";
import styles from "./Workspace.module.css";

const placeholderIcons: Record<string, IconName> = {
  explorer: "explorer",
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

/** What a viewer is given: the item its tab is for. */
export interface ItemViewProps {
  item: OpenableItem;
  /** Its tab is in front of its group. */
  visible: boolean;
}

/** An opener with the component that shows what it opens (BW-07-09). */
export interface ItemViewer extends Opener {
  component: ComponentType<ItemViewProps>;
}

/** The items open in tabs, as a view uses them. */
export interface Items {
  /** Opens an item in its viewer: a preview, or a tab that stays with `pin`. */
  open(item: OpenableItem, how?: { pin?: boolean }): void;
  /** The item on screen now, if one is. */
  shown: OpenableItem | undefined;
}

const ItemsContext = createContext<Items>({ open: () => {}, shown: undefined });

/** Opens items from a view, and says which one is on screen. */
export const useItems = () => useContext(ItemsContext);

const itemIn = (params: unknown) => (params as Partial<ItemTabParams> | undefined)?.item;

/** The item whose tab is in front: the active one, else any that shows beside it. */
function shownItem(api: DockviewApi): OpenableItem | undefined {
  const active = itemIn(api.activePanel?.params);
  return (
    active ??
    itemIn(api.panels.find((panel) => itemIn(panel.params) && panel.api.isVisible)?.params)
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
  return <View panelId={api.id} stateKey={stateKey} visible={useVisible(api)} />;
}

/** One item in its dockview panel. */
function ItemPanel({
  api,
  params,
  view: View,
}: Pick<IDockviewPanelProps, "api" | "params"> & { view: ComponentType<ItemViewProps> }) {
  const visible = useVisible(api);
  const item = itemIn(params);
  return item ? <View item={item} visible={visible} /> : null;
}

function useVisible(api: IDockviewPanelProps["api"]) {
  const [visible, setVisible] = useState(api.isVisible);
  useEffect(() => {
    setVisible(api.isVisible);
    const listener = api.onDidVisibilityChange(({ isVisible }) => setVisible(isVisible));
    return () => listener.dispose();
  }, [api]);
  return visible;
}

/** The dockview component table: one renderer per registered view and per viewer, keyed by id. */
function componentsFor(views: readonly ViewEntry[], viewers: readonly ItemViewer[]) {
  const table: Record<string, FunctionComponent<IDockviewPanelProps>> = {};
  for (const { id, component, stateKey } of views) {
    table[id] = ({ api }) => <Panel api={api} view={component} stateKey={stateKey} />;
  }
  for (const { viewerId, component } of viewers) {
    table[viewerId] = ({ api, params }) => <ItemPanel api={api} params={params} view={component} />;
  }
  return table;
}

/**
 * An item only looked at is in italics, and a double click on its tab keeps it. A view has no close
 * button: until there is a list to bring one back from (BW-07-13), closing it would lose it.
 */
function Tab(props: IDockviewPanelHeaderProps) {
  const { item, preview } = props.params as Partial<ItemTabParams>;
  if (!item) return <DockviewDefaultTab {...props} hideClose />;
  return (
    <DockviewDefaultTab
      {...props}
      title={item.id}
      data-preview={preview || undefined}
      onDoubleClick={() => preview && props.api.updateParameters({ preview: false })}
    />
  );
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

/** Whether the analyst has the left side open, and what turns that round. dockview never says. */
const SidebarContext = createContext({ shown: true, toggle: () => {} });

const SIDEBAR_KEYS = ["Ctrl", "B"];

/** At the start of the main tab strip while the left side is hidden: the way back to it. */
function ShowSidebar({ containerApi, group }: IDockviewHeaderActionsProps) {
  const { shown, toggle } = useContext(SidebarContext);
  const mobile = useMobileLayout();
  const main = containerApi.groups.find((each) => each.api.location.type === "grid");
  if (shown || mobile) return null;
  if (group !== main || !containerApi.getEdgeGroup("left")) return null;
  return (
    <div className={styles.actions}>
      <IconButton
        size="sm"
        icon="sidebar"
        label="Show the sidebar"
        kbd={SIDEBAR_KEYS}
        onClick={toggle}
      />
    </div>
  );
}

function HideSidebar() {
  const { toggle } = useContext(SidebarContext);
  return (
    <div className={styles.actions}>
      <IconButton
        size="sm"
        icon="sidebar"
        label="Hide the sidebar"
        kbd={SIDEBAR_KEYS}
        onClick={toggle}
      />
    </div>
  );
}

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
  if (mobile) return null;
  if (api.location.type === "edge" && api.location.position === "left") return <HideSidebar />;
  if (!inGrid) return null;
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
    if (!group) continue;
    if (position === "left") {
      // dockview stands the tabs of a side group on end; these read like every other strip.
      group.api.setHeaderPosition("top");
      continue;
    }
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

/**
 * Puts back the arrangement `enterMobile` replaced. The views are reused, so none remounts. What was
 * opened since isn't in it, so it opens again beside the rest.
 */
export function leaveMobile(api: DockviewApi, saved: SerializedDockview) {
  const active = itemIn(api.activePanel?.params) && api.activePanel?.id;
  const opened = api.panels
    .filter(({ id, params }) => itemIn(params) && !(id in saved.panels))
    .map(({ id, title, params, view }) => ({
      id,
      title: title ?? id,
      component: view.contentComponent,
      params: params as Record<string, unknown>,
    }));
  api.fromJSON(saved, { reuseExistingPanels: true });
  const main = api.groups.find((group) => group.api.location.type === "grid");
  for (const panel of opened)
    api.addPanel({
      ...panel,
      ...(main && { position: { referenceGroup: main } }),
      inactive: panel.id !== active,
    });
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
  /** What opens an item in a tab, the most particular first. Without any, no item opens. */
  viewers?: readonly ItemViewer[];
  /** Something is selected: the right side shows it. Without it the right side isn't there. */
  detail?: boolean;
}

const noViewers: readonly ItemViewer[] = [];

/** The one dockview instance between the bars. Every view lives in its layout tree. */
export function Workspace({
  views = placeholders,
  viewers = noViewers,
  detail = false,
}: WorkspaceProps) {
  const registered = useSyncExternalStore(views.subscribe, views.list);
  const components = useMemo(() => componentsFor(registered, viewers), [registered, viewers]);
  const openers = useMemo(() => createOpenersRegistry(viewers), [viewers]);
  const [shown, setShown] = useState<OpenableItem>();
  const mobile = useMobileLayout();
  const dock = useRef<DockviewApi>(undefined);
  const desktop = useRef<SerializedDockview>(undefined);
  // The toggles bind in onReady, together with the arrangement, so no key press falls between them.
  const unbind = useRef<() => void>(undefined);
  useEffect(() => () => unbind.current?.(), []);
  // Ctrl+Alt+B puts the right side away, and it stays away while things are picked, until the keys
  // bring it back.
  const [away, setAway] = useState(false);
  const wanted = useRef({ detail, away, mobile });
  wanted.current = { detail, away, mobile };
  const [sidebar, setSidebar] = useState(true);
  const showEdge = useCallback((position: EdgePosition, visible: boolean) => {
    if (position === "left") {
      // On a phone its views are tabs of the one group.
      if (wanted.current.mobile) return;
      dock.current?.setEdgeGroupVisible(position, visible);
      setSidebar(visible);
    }
    // Nothing selected, nothing to show: the keys never open an empty pane.
    else if (wanted.current.detail) setAway(!visible);
  }, []);
  const side = useMemo(
    () => ({ shown: sidebar, toggle: () => showEdge("left", !sidebar) }),
    [sidebar, showEdge],
  );
  const items = useMemo<Items>(
    () => ({
      open: (item, how) => void (dock.current && openItem(dock.current, openers, item, how)),
      shown,
    }),
    [openers, shown],
  );
  useEffect(() => {
    if (!dock.current) return;
    fitLayout(dock.current, mobile, desktop);
    showDetail(dock.current, detail && !away, mobile);
  }, [mobile, detail, away]);
  const onReady = ({ api }: DockviewReadyEvent) => {
    applyArrangement(api, defaultArrangement, views);
    dock.current = api;
    fitLayout(api, mobile, desktop);
    // The tabs tell which item is on screen; React keeps the same one from rendering again.
    const look = () => setShown(shownItem(api));
    api.onDidActivePanelChange(look);
    api.onDidLayoutChange(look);
    unbind.current?.();
    showDetail(api, wanted.current.detail && !wanted.current.away, mobile);
    unbind.current = bindEdgeToggles({
      isEdgeGroupVisible: (position) => api.isEdgeGroupVisible(position),
      setEdgeGroupVisible: showEdge,
    });
  };
  // dockview folds a side to an empty strip when the tab in front is clicked again. A click on the
  // tab you are looking at does nothing, as on every other strip.
  const keepOpen = (event: MouseEvent) => {
    const tab = (event.target as Element).closest(".dv-active-tab");
    const left = dock.current?.groups.find(
      ({ api: { location } }) => location.type === "edge" && location.position === "left",
    );
    if (tab && left?.element.contains(tab)) event.preventDefault();
  };
  return (
    <main className={styles.root} data-testid="workspace" onClickCapture={keepOpen}>
      <DetailContext.Provider value={detail}>
        <SidebarContext.Provider value={side}>
          <ItemsContext.Provider value={items}>
            <DockviewReact
              components={components}
              defaultTabComponent={Tab}
              prefixHeaderActionsComponent={ShowSidebar}
              rightHeaderActionsComponent={GroupActions}
              watermarkComponent={Empty}
              theme={dockviewTheme}
              onReady={onReady}
            />
          </ItemsContext.Provider>
        </SidebarContext.Provider>
      </DetailContext.Provider>
    </main>
  );
}
