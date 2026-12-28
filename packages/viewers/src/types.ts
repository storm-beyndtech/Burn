import type { CaseIndex, CaseSource } from "@burn/case-model";
import type { IconName } from "@burn/icons";
import type { ComponentType } from "react";

/** Something in the case that opens in a tab, as the shell's openers registry has it. */
export interface ViewerItem {
  /** What it is: a `file`, or a `node` of the case's graph, which is picked and not opened. */
  type: string;
  /** Unique within its type: a path for a file, its id for a node. */
  id: string;
  title: string;
  /** For a file: the line to show, counted from 1. */
  line?: number;
}

/** What every viewer is given. A viewer reads the case, and never writes to it. */
export interface ViewerProps {
  item: ViewerItem;
  /** The open case; null while it loads. */
  index: CaseIndex | null;
  /** Reads a file's bytes, as the case's source does. */
  read: CaseSource["read"];
  /** Opens something the viewer links to. */
  onOpen: (item: ViewerItem) => void;
}

/** One way to look at an item (02-architecture, "Registries"). */
export interface Viewer {
  /** Also the dockview component that renders it, so it never changes once a layout is saved. */
  id: string;
  title: string;
  icon: IconName;
  canOpen(item: ViewerItem): boolean;
  component: ComponentType<ViewerProps>;
}
