import type { DockviewApi, DockviewGroupPanel, IDockviewPanel } from "dockview-react";

/** Something in the case that opens in a tab: a note, a receipt, a wallet. */
export interface OpenableItem {
  /** What it is, e.g. `file`, `wallet` or `receipt`. */
  type: string;
  /** Unique within its type: a path for a file, an address for a wallet. */
  id: string;
  title: string;
}

/** Which viewer opens an item, as 02-architecture's registry table gives it. */
export interface Opener {
  canOpen(item: OpenableItem): boolean;
  /** The viewer's id, which is also the dockview component that renders it. */
  viewerId: string;
}

export interface OpenersRegistry {
  /** Adds an opener and returns the call that removes it. */
  register(opener: Opener): () => void;
  /** The viewer for an item: the first registered opener that takes it. */
  viewerFor(item: OpenableItem): string | undefined;
}

export function createOpenersRegistry(entries: readonly Opener[] = []): OpenersRegistry {
  const openers = new Set<Opener>(entries);
  return {
    register(opener) {
      openers.add(opener);
      return () => openers.delete(opener);
    },
    viewerFor: (item) => [...openers].find((opener) => opener.canOpen(item))?.viewerId,
  };
}

/** What an item's tab carries. The tab header draws a preview in italics (BW-07-11). */
export interface ItemTabParams {
  item: OpenableItem;
  /** Only looked at so far: the next item previewed takes its place. */
  preview: boolean;
}

const paramsOf = (panel: IDockviewPanel) => panel.params as Partial<ItemTabParams> | undefined;
const holdsItem = (group: DockviewGroupPanel | undefined) =>
  group?.panels.some((panel) => paramsOf(panel)?.item) ?? false;

/** Items open beside the items already open, else in the centre: never in a side group. */
function groupFor(dock: DockviewApi): DockviewGroupPanel | undefined {
  if (holdsItem(dock.activeGroup)) return dock.activeGroup;
  return (
    dock.groups.find(holdsItem) ?? dock.groups.find((group) => group.api.location.type === "grid")
  );
}

/**
 * Opens an item in its viewer, or shows the tab that already has it. A single click opens it as a
 * preview, which the next preview replaces; a double click pins it (`pin`), a tab that stays.
 * Returns undefined when no viewer takes the item.
 */
export function openItem(
  dock: DockviewApi,
  openers: OpenersRegistry,
  item: OpenableItem,
  { pin = false }: { pin?: boolean } = {},
): IDockviewPanel | undefined {
  const viewerId = openers.viewerFor(item);
  if (viewerId === undefined) return undefined;
  const id = `${viewerId}:${item.type}:${item.id}`;
  const open = dock.getPanel(id);
  if (open) {
    if (pin && paramsOf(open)?.preview) open.api.updateParameters({ preview: false });
    open.api.setActive();
    return open;
  }
  const replaced = pin ? undefined : dock.panels.find((panel) => paramsOf(panel)?.preview);
  const group = replaced?.group ?? groupFor(dock);
  const params: ItemTabParams = { item, preview: !pin };
  const panel = dock.addPanel({
    id,
    title: item.title,
    component: viewerId,
    params,
    ...(group && {
      position: {
        referenceGroup: group,
        ...(replaced && { index: group.panels.indexOf(replaced) }),
      },
    }),
  });
  // After the new tab is in, so a group that held only the preview never closes.
  if (replaced) dock.removePanel(replaced);
  return panel;
}
