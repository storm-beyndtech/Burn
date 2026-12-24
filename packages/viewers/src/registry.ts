import { isReceiptFile, ReceiptTab } from "./ReceiptViewer";
import type { Viewer, ViewerItem } from "./types";

/**
 * Every viewer, most particular first: the first that can open an item does. Adding a viewer is its
 * own folder and one line here.
 */
export const viewers: readonly Viewer[] = [
  {
    id: "receipt",
    title: "Receipt",
    icon: "receipt",
    canOpen: ({ type, id }) => type === "file" && isReceiptFile(id),
    component: ReceiptTab,
  },
];

/** The viewers as the shell's openers registry takes them, in the same order. */
export const viewerOpeners = (from: readonly Viewer[] = viewers) =>
  from.map(({ id, canOpen }) => ({
    viewerId: id,
    canOpen: (item: ViewerItem) => canOpen(item),
  }));
