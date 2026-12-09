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
} from "dockview-react";
import { useEffect, useRef } from "react";
import {
  type ArrangedView,
  type Arrangement,
  defaultArrangement,
} from "../../layout/default-arrangement";
import { bindEdgeToggles } from "../../layout/edge-toggles";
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

/** The one dockview instance between the bars. Every view lives in its layout tree. */
export function Workspace() {
  // The toggles bind in onReady, together with the arrangement, so no key press falls between them.
  const unbind = useRef<() => void>(undefined);
  useEffect(() => () => unbind.current?.(), []);
  const onReady = ({ api }: DockviewReadyEvent) => {
    applyArrangement(api, defaultArrangement);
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
