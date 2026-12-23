import { sizes } from "@burn/tokens";

/** A view the default arrangement opens. The views registry says what renders in its slot. */
export interface ArrangedView {
  id: string;
  title: string;
}

/** An edge group: a dockview group docked to one side of the Workspace, sized from tokens. */
export interface EdgeArrangement {
  id: string;
  initialSize: number;
  minimumSize: number;
  maximumSize: number;
  views: readonly ArrangedView[];
}

/**
 * The first layout a case gets (08-guardrails, "Default arrangement"). This is data only:
 * the Workspace adapter in chrome/Workspace turns it into dockview calls.
 */
export interface Arrangement {
  left: EdgeArrangement;
  centre: readonly ArrangedView[];
  /** Split below the centre group, `initialHeight` tall until its edge is dragged. */
  below: { initialHeight: number; views: readonly ArrangedView[] };
  right: EdgeArrangement;
}

const px = (value: string) => Number.parseFloat(value);

export const defaultArrangement: Arrangement = {
  left: {
    id: "edge-left",
    initialSize: px(sizes.sidebarMin),
    minimumSize: px(sizes.sidebarMin),
    maximumSize: px(sizes.sidebarMax),
    views: [
      { id: "explorer", title: "Explorer" },
      { id: "search", title: "Search" },
      { id: "entities", title: "Entities" },
      { id: "runs", title: "Runs" },
    ],
  },
  centre: [
    { id: "map", title: "map" },
    { id: "wal-001", title: "WAL-001.md" },
    { id: "graph", title: "graph" },
    { id: "proof", title: "proof" },
    { id: "campaign", title: "campaign" },
  ],
  // The tab, then the timeline's lanes and axis: seven rows. The main views keep the rest.
  below: {
    initialHeight: px(sizes.tabHeight) + 7 * px(sizes.rowHeight),
    views: [{ id: "timeline", title: "timeline" }],
  },
  right: {
    id: "edge-right",
    initialSize: px(sizes.inspectorMin),
    minimumSize: px(sizes.inspectorMin),
    maximumSize: px(sizes.inspectorMax),
    views: [{ id: "inspector", title: "Inspector" }],
  },
};
