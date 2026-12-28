import { sizes } from "@burn/tokens";

/** A view the default arrangement opens. The views registry says what renders in its slot. */
export interface ArrangedView {
  id: string;
  title: string;
  /** In the bar until it is asked for. */
  away?: true;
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
  /**
   * Split below the centre group, `initialHeight` tall until its edge is dragged; its Expand button
   * makes it `expandedHeight`.
   */
  below: { initialHeight: number; expandedHeight: number; views: readonly ArrangedView[] };
  /** What is selected, on its own and without a tab: there only while something is. */
  right: EdgeArrangement;
}

const px = (value: string) => Number.parseFloat(value);

export const defaultArrangement: Arrangement = {
  left: {
    id: "edge-left",
    initialSize: px(sizes.sidebarMin),
    minimumSize: px(sizes.sidebarMin),
    maximumSize: px(sizes.sidebarMax),
    // One at a time: the bar goes from one to the other.
    views: [
      { id: "explorer", title: "files" },
      { id: "search", title: "search", away: true },
      { id: "entities", title: "entities", away: true },
    ],
  },
  centre: [
    { id: "map", title: "map" },
    { id: "graph", title: "graph" },
    { id: "proof", title: "proof" },
    { id: "campaign", title: "campaign" },
    { id: "waterfall", title: "agents" },
  ],
  // The tab, then a strip of three rows to move the clock by: the main views keep the rest. Expanded
  // there is room for the timeline's lanes and its busiest wallets.
  below: {
    initialHeight: px(sizes.tabHeight) + 3 * px(sizes.rowHeight),
    expandedHeight: px(sizes.tabHeight) + 14 * px(sizes.rowHeight),
    views: [{ id: "timeline", title: "timeline" }],
  },
  right: {
    id: "edge-right",
    initialSize: px(sizes.inspectorWidth),
    minimumSize: px(sizes.inspectorMin),
    maximumSize: px(sizes.inspectorMax),
    views: [{ id: "inspector", title: "Inspector" }],
  },
};
