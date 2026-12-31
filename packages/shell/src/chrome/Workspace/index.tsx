import "dockview-react/dist/styles/dockview.css";
import type { IconName } from "@burn/icons";
import { dockviewTheme } from "@burn/themes";
import { IconButton, Text, VIEW_DRAG } from "@burn/ui";
import {
  type AddPanelOptions,
  type DockviewApi,
  DockviewDefaultTab,
  type DockviewGroupPanel,
  DockviewReact,
  type DockviewReadyEvent,
  type GetTabContextMenuItemsParams,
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
import type { Dock, DockGroup } from "../../layout/dock";
import type { Direction, Layout } from "../../layout/layout";
import { createLayout } from "../../layout/layout";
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
  search: "search",
  entities: "entities",
  map: "map",
  graph: "graph",
  proof: "proof",
  campaign: "campaign",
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
  /** Closes its tab. */
  close: () => void;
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
  return item ? <View item={item} visible={visible} close={() => api.close()} /> : null;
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

/** The layout the tabs and the buttons act on. */
const LayoutContext = createContext<Layout>(createLayout());

/** An item only looked at is in italics, and a double click on its tab keeps it. */
function Tab(props: IDockviewPanelHeaderProps) {
  const layout = useContext(LayoutContext);
  const mobile = useMobileLayout();
  const { item, preview } = props.params as Partial<ItemTabParams>;
  // A view that is closed is put away: the bar has it, and it comes back where it was.
  if (!item)
    return (
      <DockviewDefaultTab
        {...props}
        hideClose={mobile}
        closeActionOverride={() => layout.hide(props.api.id)}
      />
    );
  return (
    <DockviewDefaultTab
      {...props}
      title={item.id}
      data-preview={preview || undefined}
      onDoubleClick={() => preview && props.api.updateParameters({ preview: false })}
    />
  );
}

type TabAction = "separator" | { label: string; disabled?: boolean; action: () => void };

/** What can be done to a tab, from a right click on it. */
export function tabMenu(
  layout: Layout,
  { panel, group }: GetTabContextMenuItemsParams,
): TabAction[] {
  const { type } = group.api.location;
  const { full, canUndo } = layout.getState();
  const out = type === "floating" || type === "popout";
  const alone = group.panels.length < 2;
  const { id } = panel;
  return [
    { label: "Split right", disabled: alone, action: () => layout.split(id, "right") },
    { label: "Split down", disabled: alone, action: () => layout.split(id, "down") },
    "separator",
    { label: out ? "Put back" : "Float", action: () => layout.toggleFloat(id) },
    {
      label: "Open in a window",
      disabled: type === "popout",
      action: () => layout.popOut(id),
    },
    {
      label: full ? "Exit full screen" : "Full screen",
      disabled: type !== "grid",
      action: () => layout.toggleFull(id),
    },
    "separator",
    {
      label: "Close",
      action: () => (itemIn(panel.params) ? panel.api.close() : layout.hide(id)),
    },
    "separator",
    { label: "Undo layout change", disabled: !canUndo, action: () => layout.undo() },
    { label: "Reset layout", action: () => layout.reset() },
  ];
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

/**
 * What a group in the grid can do with its room: fill the window and come back, and, for the
 * group under the centre, open from a strip to its full lanes (BW-06-39).
 */
function GroupActions({ api, containerApi, panels, activePanel }: IDockviewHeaderActionsProps) {
  const layout = useContext(LayoutContext);
  const [full, setFull] = useState(api.isMaximized());
  const [height, setHeight] = useState(api.height);
  const [where, setWhere] = useState(api.location.type);
  useEffect(() => {
    setWhere(api.location.type);
    setHeight(api.height);
    const listeners = [
      containerApi.onDidMaximizedGroupChange(() => setFull(api.isMaximized())),
      api.onDidDimensionsChange((next) => setHeight(next.height)),
      api.onDidLocationChange(({ location }) => setWhere(location.type)),
    ];
    return () => {
      for (const listener of listeners) listener.dispose();
    };
  }, [api, containerApi]);
  const mobile = useMobileLayout();
  if (mobile || where === "edge" || !activePanel) return null;
  const { id } = activePanel;
  if (where !== "grid")
    return (
      <div className={styles.actions}>
        <IconButton
          size="sm"
          icon="restore"
          label="Put back"
          onClick={() => layout.toggleFloat(id)}
        />
      </div>
    );
  const { views, initialHeight, expandedHeight } = defaultArrangement.below;
  const below = panels.every((panel) => views.some((view) => view.id === panel.id));
  const open = height > (initialHeight + expandedHeight) / 2;
  return (
    <div className={styles.actions}>
      {below && !full && (
        <IconButton
          size="sm"
          icon={open ? "move-down" : "move-up"}
          label={open ? "Shrink" : "Expand"}
          onClick={() => layout.stretch()}
        />
      )}
      {panels.length > 1 && !full && (
        <IconButton
          size="sm"
          icon="split-right"
          label="Split right"
          onClick={() => layout.split(id, "right")}
        />
      )}
      <IconButton
        size="sm"
        icon={full ? "restore" : "maximise"}
        label={full ? "Exit full screen" : "Full screen"}
        onClick={() => layout.toggleFull(id)}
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
    const entry = view.away ? undefined : registry.get(view.id);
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

/**
 * A view alone at the left has no strip: its item in the bar names it, opens it and closes it
 * (BW-07-30). With a second one there the tabs are back, to go from one to the other.
 */
function plainLeft(api: DockviewApi) {
  const left = api.groups.find(
    ({ api: { location } }) => location.type === "edge" && location.position === "left",
  );
  if (!left || left.panels.length === 0) return;
  const alone = left.panels.length === 1;
  if (left.header.hidden !== alone) left.header.hidden = alone;
}

const edges = ["left", "right"] as const;

const inGrid = (group: DockviewGroupPanel) => group.api.location.type === "grid";

/**
 * BW-02-10: folds every visible view into one group as tabs and hides the edge groups.
 * Returns the arrangement it replaced, for `leaveMobile`. Views in a hidden edge group stay there.
 */
export function enterMobile(api: DockviewApi): SerializedDockview {
  const saved = api.toJSON();
  const active = api.activePanel;
  const hidden = new Set([
    ...edges
      .filter((edge) => !api.isEdgeGroupVisible(edge))
      .map((edge) => api.getEdgeGroup(edge)?.id),
    ...api.groups.filter((group) => inGrid(group) && !group.api.isVisible).map(({ id }) => id),
  ]);
  const open = (group: DockviewGroupPanel) => inGrid(group) && !hidden.has(group.id);
  const target =
    (active && open(active.group) ? active.group : api.groups.find(open)) ?? api.addGroup();
  for (const panel of api.panels) {
    if (panel.group === target || hidden.has(panel.group.api.id)) continue;
    panel.api.moveTo({ group: target, position: "center", skipSetActive: true });
  }
  for (const edge of edges) api.setEdgeGroupVisible(edge, false);
  active?.api.setActive();
  return saved;
}

/**
 * Puts a kept arrangement in place of the one there is. The views are reused, so none remounts. A
 * file opened since isn't in it, so it opens again beside the rest.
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

export const placeholders = createViewsRegistry(placeholderViews(defaultArrangement));

export interface WorkspaceProps {
  /** The views to render. Defaults to a placeholder for each view in the default arrangement. */
  views?: ViewsRegistry;
  /** What opens an item in a tab, the most particular first. Without any, no item opens. */
  viewers?: readonly ItemViewer[];
  /** Something is selected: the right side shows it. Without it the right side isn't there. */
  detail?: boolean;
  /** What is done to the layout, shared with the ActivityBar and the keys. */
  layout?: Layout;
  /** The case the layout is kept for. Without it the layout holds for this visit. */
  name?: string;
  /** Hears how to open an item, and which one is on screen, for what stands outside the dock. */
  onItems?: (items: Items) => void;
  /** The right side was put away with the keys, and stays away while things are picked. */
  away?: boolean;
}

const noViewers: readonly ItemViewer[] = [];

/** The one dockview instance beside the ActivityBar. Every view lives in its layout tree. */
export function Workspace({
  views = placeholders,
  viewers = noViewers,
  detail = false,
  layout: given,
  name,
  onItems,
  away = false,
}: WorkspaceProps) {
  const [own] = useState(createLayout);
  const layout = given ?? own;
  const registered = useSyncExternalStore(views.subscribe, views.list);
  const components = useMemo(() => componentsFor(registered, viewers), [registered, viewers]);
  const openers = useMemo(() => createOpenersRegistry(viewers), [viewers]);
  const [shown, setShown] = useState<OpenableItem>();
  const { bare } = useSyncExternalStore(layout.subscribe, layout.getState);
  const mobile = useMobileLayout();
  const dock = useRef<DockviewApi>(undefined);
  const desktop = useRef<SerializedDockview>(undefined);
  const detach = useRef<() => void>(undefined);
  useEffect(() => () => detach.current?.(), []);
  const wanted = useRef({ detail, away, mobile });
  wanted.current = { detail, away, mobile };
  const items = useMemo<Items>(
    () => ({
      open: (item, how) => void (dock.current && openItem(dock.current, openers, item, how)),
      shown,
    }),
    [openers, shown],
  );
  useEffect(() => onItems?.(items), [items, onItems]);
  useEffect(() => {
    if (!dock.current) return;
    fitLayout(dock.current, mobile, desktop);
    showDetail(dock.current, detail && !away, mobile);
    layout.changed();
  }, [mobile, detail, away, layout]);
  const onReady = ({ api }: DockviewReadyEvent) => {
    dock.current = api;
    const side = () =>
      showDetail(api, wanted.current.detail && !wanted.current.away, wanted.current.mobile);
    detach.current?.();
    detach.current = layout.attach({
      dock: api as unknown as Dock,
      views,
      name,
      below: defaultArrangement.below.initialHeight,
      tall: defaultArrangement.below.expandedHeight,
      windowClass: styles.window as string,
      arrange: () => applyArrangement(api, defaultArrangement, views),
      restore: (saved) => leaveMobile(api, saved as unknown as SerializedDockview),
      draws: (id) => views.get(id) !== undefined || viewers.some(({ viewerId }) => viewerId === id),
      beside: (group, direction: Direction) =>
        api.adjacentGroupInDirection(group as DockviewGroupPanel, direction) as
          | DockGroup
          | undefined,
      detail: () => wanted.current.detail && !wanted.current.away,
      mobile: () => desktop.current !== undefined,
      replaced: side,
    });
    fitLayout(api, mobile, desktop);
    side();
    // The tabs tell which item is on screen; React keeps the same one from rendering again.
    const look = () => {
      setShown(shownItem(api));
      plainLeft(api);
      layout.changed();
    };
    api.onDidActivePanelChange(look);
    api.onDidLayoutChange(look);
    // A change made by hand can be undone; the layout's own actions keep their own.
    api.onWillMutateLayout(({ kind, origin }) => {
      if (origin === "user" && kind !== "add" && kind !== "load") layout.record();
    });
    // A view dragged from the bar: dockview draws where it would go, and says where it went.
    api.onUnhandledDragOver((event) => {
      if (event.nativeEvent instanceof DragEvent && carriesView(event.nativeEvent)) event.accept();
    });
    api.onDidDrop(({ nativeEvent, group, position, index }) => {
      const id =
        nativeEvent instanceof DragEvent ? nativeEvent.dataTransfer?.getData(VIEW_DRAG) : undefined;
      if (id) layout.drop(id, group as DockGroup | undefined, position, index);
    });
    look();
  };
  // dockview folds a side to an empty strip when the tab in front is clicked again. A click on the
  // tab you are looking at does nothing, as on every other strip; its close button still closes.
  const keepOpen = (event: MouseEvent) => {
    const at = event.target as Element;
    const tab = at.closest(".dv-active-tab");
    const left = dock.current?.groups.find(
      ({ api: { location } }) => location.type === "edge" && location.position === "left",
    );
    if (tab && !at.closest("button") && left?.element.contains(tab)) event.preventDefault();
  };
  return (
    <main className={styles.root} data-testid="workspace" onClickCapture={keepOpen}>
      <LayoutContext.Provider value={layout}>
        <ItemsContext.Provider value={items}>
          <DockviewReact
            components={components}
            defaultTabComponent={Tab}
            rightHeaderActionsComponent={GroupActions}
            watermarkComponent={Empty}
            getTabContextMenuItems={(tab) => (mobile ? [] : tabMenu(layout, tab))}
            theme={dockviewTheme}
            onReady={onReady}
          />
        </ItemsContext.Provider>
      </LayoutContext.Provider>
      {bare && <Empty />}
    </main>
  );
}

const carriesView = (event: DragEvent) => event.dataTransfer?.types.includes(VIEW_DRAG) ?? false;
