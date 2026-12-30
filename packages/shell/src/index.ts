export type { WindowControls } from "./chrome/TitleBar";
export {
  type Items,
  type ItemViewer,
  type ItemViewProps,
  placeholderViews,
  useItems,
} from "./chrome/Workspace";
export { LAYOUT_WITHOUT_KEYS, layoutCommands } from "./commands/layout";
export {
  PROPOSAL_KEYS,
  PROPOSAL_OPEN,
  type ProposalDesk,
  proposalCommands,
} from "./commands/proposals";
export { type ContextKeys, holds } from "./context-keys";
export { Frame, type FrameProps } from "./Frame";
export {
  bindKeys,
  conflicts,
  defaultKeybindings,
  type Keybinding,
  keysOf,
} from "./keybindings";
export {
  type ArrangedView,
  type Arrangement,
  defaultArrangement,
} from "./layout/default-arrangement";
export { createLayout, type Layout, type LayoutState } from "./layout/layout";
export {
  createViewStateStore,
  type ScrollPosition,
  useScrollMemory,
  useViewState,
  type ViewStateStore,
  viewState,
} from "./layout/view-state";
export {
  type Command,
  type CommandsRegistry,
  createCommandsRegistry,
} from "./registries/commands";
export {
  createOpenersRegistry,
  type ItemTabParams,
  type OpenableItem,
  type Opener,
  type OpenersRegistry,
  openItem,
} from "./registries/openers";
export {
  createViewsRegistry,
  type ViewEntry,
  type ViewPlacement,
  type ViewProps,
  type ViewsRegistry,
} from "./registries/views";
export * from "./views";
