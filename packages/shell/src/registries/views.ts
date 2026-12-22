import type { IconName } from "@burn/icons";
import type { ComponentType } from "react";

/** Where a view opens the first time: an edge group, the centre group or the group split below it. */
export type ViewPlacement = "left" | "centre" | "below" | "right";

/** What the Workspace hands every view it renders. */
export interface ViewProps {
  /** The dockview panel id: the view id, or the view id plus a suffix for a second instance. */
  panelId: string;
  /** The key the view's UI state is kept under (BW-06-02). */
  stateKey: string;
  /**
   * The view's tab is in front of its group and the group is showing. A view kept mounted behind
   * its tab (`renderer: "always"`) can rest while this is false (BW-06-23).
   */
  visible: boolean;
}

/** One view, as 02-architecture's registry table gives it. */
export interface ViewEntry {
  id: string;
  title: string;
  icon: IconName;
  component: ComponentType<ViewProps>;
  defaultPlacement: ViewPlacement;
  /** At most one instance; opening it again shows the open one. */
  singleton: boolean;
  /** `always` keeps the view mounted while its tab is hidden: heavy views (map, graph) use it. */
  renderer: "always" | "onlyWhenVisible";
  stateKey: string;
}

/** The views the ActivityBar lists and the Workspace renders. Registering a view is one entry. */
export interface ViewsRegistry {
  /** Adds a view and returns the call that removes it. A second entry with the same id throws. */
  register(entry: ViewEntry): () => void;
  get(id: string): ViewEntry | undefined;
  /** Every registered view, in the order it was registered: the ActivityBar's order. */
  list(): readonly ViewEntry[];
  /** Calls `listener` after each register or removal; returns the unsubscribe. */
  subscribe(listener: () => void): () => void;
}

export function createViewsRegistry(entries: readonly ViewEntry[] = []): ViewsRegistry {
  const views = new Map<string, ViewEntry>();
  const listeners = new Set<() => void>();
  let listed: readonly ViewEntry[] = [];
  const changed = () => {
    listed = [...views.values()];
    for (const listener of [...listeners]) listener();
  };
  const registry: ViewsRegistry = {
    register(entry) {
      if (views.has(entry.id))
        throw new Error(`a view with id "${entry.id}" is already registered`);
      views.set(entry.id, entry);
      changed();
      return () => {
        if (views.get(entry.id) !== entry) return;
        views.delete(entry.id);
        changed();
      };
    },
    get: (id) => views.get(id),
    list: () => listed,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  for (const entry of entries) registry.register(entry);
  return registry;
}
