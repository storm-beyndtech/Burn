import "dockview-react/dist/styles/dockview.css";
import { dockviewTheme } from "@burn/themes";
import { Text } from "@burn/ui";
import {
  type AddPanelOptions,
  type DockviewApi,
  type DockviewGroupPanel,
  DockviewReact,
  type DockviewReadyEvent,
  type IDockviewPanelProps,
  type SerializedDockview,
} from "dockview-react";
import { type RefObject, useEffect, useRef } from "react";
import {
  type ArrangedView,
  type Arrangement,
  defaultArrangement,
} from "../../layout/default-arrangement";
import { bindEdgeToggles } from "../../layout/edge-toggles";
import { useMobileLayout } from "../../layout/mobile";
import { PlaceholderView } from "../../layout/PlaceholderView";
import styles from "./Workspace.module.css";

const components = {
  placeholder: ({ api }: IDockviewPanelProps) => <PlaceholderView id={api.id} />,
};

function Empty() {
  return (
    <div className={styles.empty} data-testid="workspace-empty">
      <Text size="sm" tone="faint">
        No views open
      </Text>
    </div>
  );
}

/** Adds views as tabs of one group; the first view creates the group where `position` says. */
function addStack(
  api: DockviewApi,
  views: readonly ArrangedView[],
  position?: AddPanelOptions["position"],
): DockviewGroupPanel | undefined {
  const [first, ...rest] = views;
  if (!first) return undefined;
  const panel = api.addPanel({
    id: first.id,
    title: first.title,
    component: "placeholder",
    ...(position && { position }),
  });
  for (const view of rest) {
    api.addPanel({
      id: view.id,
      title: view.title,
      component: "placeholder",
      position: { referenceGroup: panel.group },
      inactive: true,
    });
  }
  return panel.group;
}

/** Opens an arrangement in an empty dockview instance: the centre first, then the edge groups around it. */
export function applyArrangement(api: DockviewApi, arrangement: Arrangement) {
  const centre = addStack(api, arrangement.centre);
  if (centre) addStack(api, arrangement.below, { referenceGroup: centre, direction: "below" });
  for (const position of ["left", "right"] as const) {
    const { views, ...edge } = arrangement[position];
    const group = api.addEdgeGroup(position, edge);
    addStack(api, views, { referenceGroup: group.id });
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

/** The one dockview instance between the bars. Every view lives in its layout tree. */
export function Workspace() {
  const mobile = useMobileLayout();
  const dock = useRef<DockviewApi>(undefined);
  const desktop = useRef<SerializedDockview>(undefined);
  // The toggles bind in onReady, together with the arrangement, so no key press falls between them.
  const unbind = useRef<() => void>(undefined);
  useEffect(() => () => unbind.current?.(), []);
  useEffect(() => {
    if (dock.current) fitLayout(dock.current, mobile, desktop);
  }, [mobile]);
  const onReady = ({ api }: DockviewReadyEvent) => {
    applyArrangement(api, defaultArrangement);
    dock.current = api;
    fitLayout(api, mobile, desktop);
    unbind.current?.();
    unbind.current = bindEdgeToggles(api);
  };
  return (
    <main className={styles.root} data-testid="workspace">
      <DockviewReact
        components={components}
        watermarkComponent={Empty}
        theme={dockviewTheme}
        onReady={onReady}
      />
    </main>
  );
}
