export { placeholderViews } from "./chrome/Workspace";
export { Frame, type FrameProps } from "./Frame";
export {
  type ArrangedView,
  type Arrangement,
  defaultArrangement,
} from "./layout/default-arrangement";
export {
  createViewStateStore,
  type ScrollPosition,
  useScrollMemory,
  useViewState,
  type ViewStateStore,
  viewState,
} from "./layout/view-state";
export {
  createViewsRegistry,
  type ViewEntry,
  type ViewPlacement,
  type ViewProps,
  type ViewsRegistry,
} from "./registries/views";
