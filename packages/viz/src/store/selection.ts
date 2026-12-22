import { createStore, type StoreApi, useStore } from "zustand";

/**
 * BW-06-05: the one selection every view, the Inspector and popouts share (09-visualization).
 * Ids are knowledge-graph node ids. Views never talk to each other: each reads and writes here.
 * Session only (02-architecture, "State"). Popout windows render from the main window's React
 * tree, so they read this same store.
 */
export interface SelectionState {
  /** Selected node ids, in the order they were selected. */
  selectedIds: readonly string[];
  hoveredId: string | null;
  /** From and to, in milliseconds since the epoch, both included; null for all time. */
  timeWindow: readonly [number, number] | null;
  /**
   * The replay's clock, in milliseconds since the epoch; null shows the whole case (BW-06-20).
   * One clock for every view: the map plays and steps it, the timeline draws its head.
   */
  cursor: number | null;
  /** `replace` (a click), `add` (shift-click) or `toggle` (ctrl/cmd-click). */
  select(ids: readonly string[], mode?: "replace" | "add" | "toggle"): void;
  clearSelection(): void;
  hover(id: string | null): void;
  /** Sets the shared window; the ends may come in either order. */
  setTimeWindow(window: readonly [number, number] | null): void;
  /** Moves the replay's clock; null goes back to the whole case. */
  setCursor(time: number | null): void;
  /** A new case starts from nothing: no selection, hover, window or clock. */
  reset(): void;
}

export type SelectionStore = StoreApi<SelectionState>;

const sameIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, i) => id === b[i]);

const unique = (ids: readonly string[]) => [...new Set(ids)];

export function createSelectionStore(): SelectionStore {
  return createStore<SelectionState>()((set, get) => {
    // Each action leaves the state object alone when nothing changes, so no view re-renders.
    const setIds = (next: readonly string[]) => {
      if (!sameIds(get().selectedIds, next)) set({ selectedIds: next });
    };
    return {
      selectedIds: [],
      hoveredId: null,
      timeWindow: null,
      cursor: null,
      select(ids, mode = "replace") {
        const current = get().selectedIds;
        if (mode === "replace") setIds(unique(ids));
        else if (mode === "add") setIds(unique([...current, ...ids]));
        else {
          const toggled = new Set(ids);
          const kept = current.filter((id) => !toggled.has(id));
          const added = unique(ids).filter((id) => !current.includes(id));
          setIds([...kept, ...added]);
        }
      },
      clearSelection: () => setIds([]),
      hover(id) {
        if (get().hoveredId !== id) set({ hoveredId: id });
      },
      setTimeWindow(window) {
        if (window && !window.every(Number.isFinite)) {
          throw new RangeError("a time window needs two finite times");
        }
        const next = window ? ([Math.min(...window), Math.max(...window)] as const) : null;
        const current = get().timeWindow;
        if (
          next === current ||
          (next && current && next[0] === current[0] && next[1] === current[1])
        ) {
          return;
        }
        set({ timeWindow: next });
      },
      setCursor(time) {
        if (time !== null && !Number.isFinite(time)) {
          throw new RangeError("the clock needs a finite time");
        }
        if (get().cursor !== time) set({ cursor: time });
      },
      reset() {
        const { selectedIds, hoveredId, timeWindow, cursor } = get();
        if (selectedIds.length === 0 && hoveredId === null && !timeWindow && cursor === null)
          return;
        set({ selectedIds: [], hoveredId: null, timeWindow: null, cursor: null });
      },
    };
  });
}

/** The session's store. */
export const selection = createSelectionStore();

/** Reads part of the selection in a component; re-renders only when that part changes. */
export function useSelection<T>(
  pick: (state: SelectionState) => T,
  store: SelectionStore = selection,
): T {
  return useStore(store, pick);
}
