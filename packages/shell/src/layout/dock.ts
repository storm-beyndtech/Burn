// Only chrome/Workspace may import dockview, so this states the part of its API that the layout
// uses. The Workspace hands its own instance over, and TypeScript checks that it fits.

export type EdgePosition = "left" | "right";
export type DropPosition = "top" | "bottom" | "left" | "right" | "center";

export interface DockGroup {
  id: string;
  panels: readonly DockPanel[];
  activePanel: DockPanel | undefined;
  api: {
    location: { type: string; position?: string };
    isVisible: boolean;
    setVisible(visible: boolean): void;
    isMaximized(): boolean;
    expand(): void;
    setSize(size: { width?: number; height?: number }): void;
    height: number;
    isCollapsed(): boolean;
  };
}

export interface DockPanel {
  id: string;
  title: string | undefined;
  params: Record<string, unknown> | undefined;
  group: DockGroup;
  api: {
    /** Its tab is in front of its group. */
    isActive: boolean;
    isVisible: boolean;
    setActive(): void;
    moveTo(to: { group?: DockGroup; position?: DropPosition; index?: number }): void;
  };
}

/** A layout as dockview writes it: plain data. Only what is read here is spelled out. */
export interface SavedDock {
  panels: Record<string, { contentComponent?: string }>;
  floatingGroups?: { data?: { id: string }; position: Record<string, number> }[];
}

export interface Dock {
  width: number;
  height: number;
  groups: readonly DockGroup[];
  panels: readonly DockPanel[];
  activeGroup: DockGroup | undefined;
  getPanel(id: string): DockPanel | undefined;
  addPanel(options: Record<string, unknown>): DockPanel;
  addGroup(options: { direction: "below" }): DockGroup;
  removePanel(panel: DockPanel): void;
  getEdgeGroup(position: EdgePosition): { id: string } | undefined;
  isEdgeGroupVisible(position: EdgePosition): boolean;
  setEdgeGroupVisible(position: EdgePosition, visible: boolean): void;
  maximizeGroup(panel: DockPanel): void;
  hasMaximizedGroup(): boolean;
  exitMaximizedGroup(): void;
  addFloatingGroup(panel: DockPanel, options?: Record<string, unknown>): void;
  addPopoutGroup(panel: DockPanel, options?: Record<string, unknown>): Promise<boolean>;
  toJSON(): unknown;
}

/** A side group's place, or undefined for a group anywhere else. */
export const edgeOf = (group: DockGroup): EdgePosition | undefined =>
  group.api.location.type === "edge" ? (group.api.location.position as EdgePosition) : undefined;

export const inGrid = (group: DockGroup) => group.api.location.type === "grid";

export function groupShown(dock: Dock, group: DockGroup): boolean {
  const edge = edgeOf(group);
  return edge ? dock.isEdgeGroupVisible(edge) : group.api.isVisible;
}

/** The first group of the grid on screen: where a view goes when its own place is gone. */
export const mainGroup = (dock: Dock) =>
  dock.groups.find((group) => inGrid(group) && group.api.isVisible);
