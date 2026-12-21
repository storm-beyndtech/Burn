import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

/**
 * Each view's UI state (scroll, expanded rows, camera, filters), kept by the view's `stateKey`
 * outside React, so unmounting a view (hidden tab, another group, a popout) never loses it.
 * Session only (02-architecture, "State"): the layout envelope persists what outlives a reload.
 */
export interface ViewStateStore {
  get<T>(key: string): T | undefined;
  set<T>(key: string, value: T): void;
  /** Calls `listener` when the value under `key` changes; returns the unsubscribe. */
  subscribe(key: string, listener: () => void): () => void;
  /** Forgets one view's state, or every view's with no key (closing the case). */
  clear(key?: string): void;
}

export function createViewStateStore(): ViewStateStore {
  const values = new Map<string, unknown>();
  const listeners = new Map<string, Set<() => void>>();
  const notify = (key: string) => {
    for (const listener of [...(listeners.get(key) ?? [])]) listener();
  };
  return {
    get: <T>(key: string) => values.get(key) as T | undefined,
    set(key, value) {
      if (Object.is(values.get(key), value)) return;
      values.set(key, value);
      notify(key);
    },
    subscribe(key, listener) {
      const set = listeners.get(key) ?? new Set<() => void>();
      listeners.set(key, set);
      set.add(listener);
      return () => {
        set.delete(listener);
        if (set.size === 0) listeners.delete(key);
      };
    },
    clear(key) {
      const keys = key === undefined ? [...values.keys()] : [key];
      for (const each of keys) {
        values.delete(each);
        notify(each);
      }
    },
  };
}

/** The session's store, shared by every view the Workspace renders. */
export const viewState = createViewStateStore();

type Update<T> = T | ((previous: T) => T);

/**
 * Like `useState`, but kept under `key` (usually `${stateKey}/filters` or similar), so the value
 * survives the view unmounting. `initial` is used only until the first `set`.
 */
export function useViewState<T>(
  key: string,
  initial: T,
  store: ViewStateStore = viewState,
): [T, (update: Update<T>) => void] {
  // `initial` is read only while nothing is stored, so later renders' literals are ignored.
  const fallback = useRef(initial).current;
  const subscribe = useCallback(
    (listener: () => void) => store.subscribe(key, listener),
    [key, store],
  );
  const read = () => {
    const value = store.get<T>(key);
    return value === undefined ? fallback : value;
  };
  const value = useSyncExternalStore(subscribe, read, read);
  const set = useCallback(
    (update: Update<T>) => {
      const previous = store.get<T>(key);
      const base = previous === undefined ? fallback : previous;
      store.set(key, typeof update === "function" ? (update as (p: T) => T)(base) : update);
    },
    [key, store, fallback],
  );
  return [value, set];
}

/** A scroll position: both axes, in CSS pixels. */
export interface ScrollPosition {
  top: number;
  left: number;
}

/**
 * Keeps an element's scroll position under `${stateKey}/scroll`. Attach the returned ref to the
 * element that scrolls: the position is restored when it mounts and saved on every scroll.
 */
export function useScrollMemory<E extends HTMLElement>(
  stateKey: string,
  store: ViewStateStore = viewState,
) {
  const key = `${stateKey}/scroll`;
  const cleanup = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => cleanup.current?.(), []);
  return useCallback(
    (node: E | null) => {
      cleanup.current?.();
      cleanup.current = undefined;
      if (!node) return;
      const saved = store.get<ScrollPosition>(key);
      if (saved) {
        node.scrollTop = saved.top;
        node.scrollLeft = saved.left;
      }
      const save = () =>
        store.set<ScrollPosition>(key, { top: node.scrollTop, left: node.scrollLeft });
      node.addEventListener("scroll", save, { passive: true });
      cleanup.current = () => node.removeEventListener("scroll", save);
    },
    [key, store],
  );
}
