import { IconButton, Toolbar, ToolbarGroup } from "@burn/ui";
import type { CameraActions } from "./actions";
import styles from "./Camera.module.css";

export type CameraControlsProps = {
  /** What the buttons do: from `cameraActions` on the view's renderer. */
  actions: CameraActions;
  /** The selected node ids; Focus is unavailable while there are none. */
  selection: readonly string[];
  className?: string;
};

/**
 * Zoom, fit and focus-selection in a corner Toolbar, shared by GraphView and OperationMap. Fit is
 * the replay's Fit button (`.ws-layers`, the Scan glyph, F). One Tab stop; the arrow keys move
 * between the buttons.
 */
export function CameraControls({ actions, selection, className }: CameraControlsProps) {
  return (
    <Toolbar label="Camera" className={[styles.root, className].filter(Boolean).join(" ")}>
      <ToolbarGroup>
        <IconButton icon="zoom-in" label="Zoom in" kbd={["+"]} onClick={actions.zoomIn} />
        <IconButton icon="zoom-out" label="Zoom out" kbd={["-"]} onClick={actions.zoomOut} />
      </ToolbarGroup>
      <ToolbarGroup>
        <IconButton icon="fit" label="Fit to view" kbd={["F"]} onClick={actions.fit} />
        <IconButton
          icon="focus"
          label="Focus the selection"
          kbd={["."]}
          disabled={selection.length === 0}
          onClick={() => actions.focus(selection)}
        />
      </ToolbarGroup>
    </Toolbar>
  );
}
