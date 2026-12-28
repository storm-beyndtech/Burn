// BW-07-13: putting a view away and getting it back where it was. The last view of a group takes
// the group with it, hidden and not removed, so its size and its neighbours keep. One of several
// leaves the tree, and what is kept is its group and its place among the tabs.
import type { ViewPlace } from "@burn/ui";
import type { ViewEntry } from "../registries/views";
import { type Dock, type DockGroup, edgeOf, groupShown, mainGroup, type SavedDock } from "./dock";

/** A view that left the tree, and where it was. */
export interface Parked {
  view: string;
  group: string;
  index: number;
  /** Where its own floating group was, when it had one. */
  float?: Record<string, number>;
}

/** Hides a whole group, or shows it. False for one that can't be hidden: another window. */
function setGroupShown(dock: Dock, group: DockGroup, shown: boolean): boolean {
  const edge = edgeOf(group);
  if (edge) dock.setEdgeGroupVisible(edge, shown);
  else if (group.api.location.type === "grid") group.api.setVisible(shown);
  else return false;
  return true;
}

/** Puts a view away. What to keep to bring it back, unless its group keeps that itself. */
export function hideView(dock: Dock, id: string): Parked | undefined {
  const panel = dock.getPanel(id);
  if (!panel) return undefined;
  const { group } = panel;
  if (group.panels.length === 1 && setGroupShown(dock, group, false)) return undefined;
  const float = (dock.toJSON() as SavedDock).floatingGroups?.find(
    ({ data }) => data?.id === group.id && group.panels.length === 1,
  )?.position;
  const parked = { view: id, group: group.id, index: group.panels.indexOf(panel) };
  dock.removePanel(panel);
  return { ...parked, ...(float && { float }) };
}

/** Where a view goes when nothing remembers where it was: its place in the default arrangement. */
function defaultPlace(dock: Dock, view: ViewEntry, below: number): Record<string, unknown> {
  const main = mainGroup(dock);
  const edge = view.defaultPlacement === "left" ? dock.getEdgeGroup("left") : undefined;
  if (edge) return { position: { referenceGroup: edge.id } };
  if (!main) return { position: { direction: "left" } };
  if (view.defaultPlacement !== "below") return { position: { referenceGroup: main.id } };
  // Under everything, as it first was, and not under one group of several.
  return {
    position: { direction: "below" },
    initialHeight: below,
    minimumHeight: below,
  };
}

/**
 * Brings a view forward, back where it was if it was put away. Returns what is still parked: the
 * view leaves the list, and one that was alone in a hidden group joins it.
 */
export function showView(
  dock: Dock,
  view: ViewEntry,
  parked: readonly Parked[],
  below: number,
): readonly Parked[] {
  const open = dock.getPanel(view.id);
  if (open) {
    if (!groupShown(dock, open.group)) setGroupShown(dock, open.group, true);
    open.api.setActive();
    return parked;
  }
  const spot = parked.find((each) => each.view === view.id);
  const rest = parked.filter((each) => each !== spot);
  const group = dock.groups.find(({ id }) => id === spot?.group);
  // Its group is there but hidden with another view in it: that one stays away.
  const other = group && !groupShown(dock, group) ? group.panels[0] : undefined;
  const panel = dock.addPanel({
    id: view.id,
    title: view.title,
    component: view.id,
    renderer: view.renderer,
    ...(group
      ? {
          position: {
            referenceGroup: group.id,
            index: Math.min(spot?.index ?? 0, group.panels.length),
          },
        }
      : defaultPlace(dock, view, below)),
  });
  if (other) {
    rest.push({ view: other.id, group: other.group.id, index: other.group.panels.indexOf(other) });
    dock.removePanel(other);
  }
  if (!group && spot?.float) {
    const { width, height, ...position } = spot.float;
    dock.addFloatingGroup(panel, { width, height, position });
  }
  // A side that had been emptied is folded to a strip, and may be hidden.
  if (edgeOf(panel.group) && panel.group.api.isCollapsed()) panel.group.api.expand();
  if (!groupShown(dock, panel.group)) setGroupShown(dock, panel.group, true);
  panel.api.setActive();
  return rest;
}

/** Where a view is: on screen, behind another tab, or put away. */
export function placeOf(dock: Dock, id: string): ViewPlace {
  const panel = dock.getPanel(id);
  if (!panel || !groupShown(dock, panel.group)) return "hidden";
  return panel.group.activePanel === panel ? "shown" : "behind";
}
