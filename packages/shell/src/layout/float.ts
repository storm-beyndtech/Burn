// BW-07-15: a view over the others in a box of its own, and back into the grid where it was.
import type { ViewPlacement } from "../registries/views";
import { type Dock, type DockGroup, type DockPanel, edgeOf, inGrid, mainGroup } from "./dock";

/** Where a tab was before it was lifted out. */
export interface Origin {
  group: string;
  index: number;
  height: number;
}

/** Half the workspace each way, in its middle. */
export function floatPanel(dock: Dock, panel: DockPanel) {
  const width = Math.round(dock.width / 2);
  const height = Math.round(dock.height / 2);
  dock.addFloatingGroup(panel, {
    width,
    height,
    position: { left: Math.round(width / 2), top: Math.round(height / 2) },
  });
}

export const originOf = (panel: DockPanel, height: number): Origin => ({
  group: panel.group.id,
  index: panel.group.panels.indexOf(panel),
  height,
});

const docked = (group: DockGroup) => inGrid(group) || edgeOf(group) !== undefined;

/** Puts a lifted tab back beside its old neighbours, or where its kind of view goes by default. */
export function dockPanel(
  dock: Dock,
  panel: DockPanel,
  origin: Origin | undefined,
  placement: ViewPlacement,
) {
  const old = dock.groups.find((group) => group.id === origin?.group && docked(group));
  if (old && old !== panel.group) {
    panel.api.moveTo({ group: old, position: "center", index: origin?.index ?? 0 });
    return;
  }
  const left = dock.groups.find((group) => edgeOf(group) === "left");
  const main = mainGroup(dock);
  if (placement === "left" && left) {
    panel.api.moveTo({ group: left, position: "center" });
    if (left.api.isCollapsed()) left.api.expand();
    dock.setEdgeGroupVisible("left", true);
  } else if (placement === "below" || !main) {
    panel.api.moveTo({ group: dock.addGroup({ direction: "below" }), position: "center" });
    if (origin) panel.group.api.setSize({ height: origin.height });
  } else panel.api.moveTo({ group: main, position: "center" });
}
