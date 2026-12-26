/** Something in the case that opens in a tab: a note, a receipt, a wallet. */
export interface OpenableItem {
  /** What it is, e.g. `file`, `wallet` or `receipt`. */
  type: string;
  /** Unique within its type: a path for a file, an address for a wallet. */
  id: string;
  title: string;
  /** For a file: the line to show, counted from 1. */
  line?: number;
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

// Only chrome/Workspace may import dockview, so this states the part of its API that opening uses.
export interface ItemTab {
  id: string;
  params?: Record<string, unknown> | undefined;
  group: TabGroup;
  api: { setActive(): void; updateParameters(params: Partial<ItemTabParams>): void };
}
export interface TabGroup {
  panels: readonly ItemTab[];
  api: { location: { type: string }; isVisible?: boolean };
}
export interface Dock<Tab extends ItemTab> {
  panels: readonly Tab[];
  groups: readonly Tab["group"][];
  activeGroup: Tab["group"] | undefined;
  getPanel(id: string): Tab | undefined;
  addPanel(options: {
    id: string;
    title: string;
    component: string;
    params: ItemTabParams;
    position?: { referenceGroup: Tab["group"]; index?: number };
  }): Tab;
  removePanel(tab: Tab): void;
}

const paramsOf = (tab: ItemTab) => tab.params as Partial<ItemTabParams> | undefined;
const holdsItem = (group: TabGroup | undefined) =>
  group?.panels.some((panel) => paramsOf(panel)?.item) ?? false;

/** Items open beside the items already open, else in the centre: never in a side group. */
function groupFor<Tab extends ItemTab>(dock: Dock<Tab>): Tab["group"] | undefined {
  if (holdsItem(dock.activeGroup)) return dock.activeGroup;
  const shown = dock.groups.filter(({ api }) => api.isVisible !== false);
  return shown.find(holdsItem) ?? shown.find((group) => group.api.location.type === "grid");
}

/**
 * Opens an item in its viewer, or shows the tab that already has it. A single click opens it as a
 * preview, which the next preview replaces; a double click pins it (`pin`), a tab that stays.
 * Returns undefined when no viewer takes the item.
 */
export function openItem<Tab extends ItemTab>(
  dock: Dock<Tab>,
  openers: OpenersRegistry,
  item: OpenableItem,
  { pin = false }: { pin?: boolean } = {},
): Tab | undefined {
  const viewerId = openers.viewerFor(item);
  if (viewerId === undefined) return undefined;
  const id = `${viewerId}:${item.type}:${item.id}`;
  const open = dock.getPanel(id);
  if (open) {
    if (pin && paramsOf(open)?.preview) open.api.updateParameters({ preview: false });
    // Asked for a line of it, a file already open goes to that line.
    if (item.line !== undefined) open.api.updateParameters({ item });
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
