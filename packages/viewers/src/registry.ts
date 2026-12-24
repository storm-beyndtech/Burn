import type { Viewer, ViewerItem } from "./types";

/**
 * Every viewer, most particular first: the first that can open an item does. Adding a viewer is its
 * own folder and one line here.
 */
export const viewers: readonly Viewer[] = [];

/** The viewers as the shell's openers registry takes them, in the same order. */
export const viewerOpeners = (from: readonly Viewer[] = viewers) =>
  from.map(({ id, canOpen }) => ({
    viewerId: id,
    canOpen: (item: ViewerItem) => canOpen(item),
  }));
