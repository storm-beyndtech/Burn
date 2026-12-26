// BW-07-14: one group over the whole window. dockview hides the other groups of the grid; the side
// groups are not in the grid, so they are hidden here, and only those that were there come back.
import type { Dock, DockPanel, EdgePosition } from "./dock";

const edges = ["left", "right"] as const;

/** Fills the window with a panel's group. Returns the sides it hid, for `leaveFull`. */
export function fillWith(dock: Dock, panel: DockPanel): readonly EdgePosition[] {
  dock.maximizeGroup(panel);
  const hid = edges.filter((edge) => dock.isEdgeGroupVisible(edge));
  for (const edge of hid) dock.setEdgeGroupVisible(edge, false);
  return hid;
}

/** Back to every group at the size it had. The right side comes only while it has something to say. */
export function leaveFull(dock: Dock, hid: readonly EdgePosition[], detail: boolean) {
  // The sides first: the grid is then as wide as it was, and each group fits its old size.
  for (const edge of hid) if (edge !== "right" || detail) dock.setEdgeGroupVisible(edge, true);
  if (dock.hasMaximizedGroup()) dock.exitMaximizedGroup();
}
