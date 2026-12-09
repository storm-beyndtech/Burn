// BW-02-09: Ctrl+B shows and hides the left edge group, Ctrl+Alt+B the right one.
// Hiding keeps the group's views mounted, so their state survives, and dockview restores the
// group at the size it had. Only chrome/Workspace may import dockview, so this module states the
// two methods it needs instead of importing the API type.

export type EdgePosition = "left" | "right";

/** The part of dockview's API the toggles use. */
export interface EdgeGroupVisibility {
  isEdgeGroupVisible(position: EdgePosition): boolean;
  setEdgeGroupVisible(position: EdgePosition, visible: boolean): void;
}

type Keys = Pick<KeyboardEvent, "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">;

/** The edge a key press toggles, if any. Cmd stands in for Ctrl on macOS. */
export function edgeForKeys(event: Keys): EdgePosition | undefined {
  if (event.code !== "KeyB" || event.shiftKey) return undefined;
  if (!(event.ctrlKey || event.metaKey)) return undefined;
  return event.altKey ? "right" : "left";
}

export function toggleEdge(api: EdgeGroupVisibility, position: EdgePosition) {
  api.setEdgeGroupVisible(position, !api.isEdgeGroupVisible(position));
}

/** Listens for the toggle keys on `target` and returns the function that stops listening. */
export function bindEdgeToggles(api: EdgeGroupVisibility, target: Window = window) {
  const onKeyDown = (event: KeyboardEvent) => {
    const position = edgeForKeys(event);
    if (!position) return;
    event.preventDefault();
    toggleEdge(api, position);
  };
  target.addEventListener("keydown", onKeyDown);
  return () => target.removeEventListener("keydown", onKeyDown);
}
