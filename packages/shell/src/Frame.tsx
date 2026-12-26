import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityBar } from "./chrome/ActivityBar";
import { StatusBar } from "./chrome/StatusBar";
import { type ItemViewer, placeholders, Workspace } from "./chrome/Workspace";
import { layoutCommands } from "./commands/layout";
import styles from "./Frame.module.css";
import { bindKeys } from "./keybindings";
import { createLayout } from "./layout/layout";
import { useMobileLayout } from "./layout/mobile";
import { createCommandsRegistry } from "./registries/commands";
import type { ViewsRegistry } from "./registries/views";

export interface FrameProps {
  /** The views the Workspace renders; a placeholder for each view in the default arrangement by default. */
  views?: ViewsRegistry;
  /** What opens an item of the case in a tab. */
  viewers?: readonly ItemViewer[];
  /** Something is selected that the right side can show. Without it the right side isn't there. */
  detail?: boolean;
  /** The case: its layout is kept under this name, and comes back with it. */
  name?: string;
}

/**
 * The fixed frame: the ActivityBar beside the Workspace, over the StatusBar (08-guardrails, "The
 * frame"). The TitleBar joins them when it has something to hold (BW-07-10). Under `bp-mobile` it
 * carries `data-layout="mobile"`, which the bars read (BW-02-10).
 */
export function Frame({ views = placeholders, viewers, detail = false, name }: FrameProps = {}) {
  const mobile = useMobileLayout();
  const [layout] = useState(createLayout);
  // Ctrl+Alt+B puts the right side away, and it stays away while things are picked, until the keys
  // bring it back. Nothing selected, nothing to show: they never open an empty pane.
  const [away, setAway] = useState(false);
  const selected = useRef(detail);
  selected.current = detail;
  const toggleDetail = useCallback(() => {
    if (selected.current) setAway((was) => !was);
  }, []);
  useEffect(() => {
    const commands = createCommandsRegistry([
      ...layoutCommands(layout, views.list()),
      {
        id: "view.toggle.inspector",
        title: "Show or hide the Inspector",
        category: "View",
        run: toggleDetail,
      },
    ]);
    const unbind = bindKeys(commands);
    // Escape leaves the full screen, unless something nearer had a use for it.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && layout.getState().full)
        layout.toggleFull();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      unbind();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [layout, views, toggleDetail]);
  return (
    <div className={styles.root} data-testid="frame" data-layout={mobile ? "mobile" : undefined}>
      <ActivityBar layout={layout} views={views} mobile={mobile} />
      <Workspace
        key={name}
        layout={layout}
        views={views}
        detail={detail}
        away={away}
        {...(viewers && { viewers })}
        {...(name !== undefined && { name })}
      />
      <StatusBar />
    </div>
  );
}
