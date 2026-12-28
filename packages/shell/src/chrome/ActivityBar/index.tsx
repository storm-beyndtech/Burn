import { ActivityBarItem } from "@burn/ui";
import { useSyncExternalStore } from "react";
import type { Layout } from "../../layout/layout";
import type { ViewsRegistry } from "../../registries/views";
import styles from "./ActivityBar.module.css";
import { BurnMark } from "./BurnMark";

/**
 * Every view of the case, on screen or not (BW-07-13), with the one in use marked: down the left side, or along the bottom on a
 * phone. The right side's views aren't in it: they come with what is selected.
 */
export function ActivityBar({
  layout,
  views,
  mobile,
}: {
  layout: Layout;
  views: ViewsRegistry;
  mobile: boolean;
}) {
  const { places, active } = useSyncExternalStore(layout.subscribe, layout.getState);
  const listed = useSyncExternalStore(views.subscribe, views.list).filter(
    ({ defaultPlacement }) => defaultPlacement !== "right",
  );
  return (
    <nav className={styles.root} aria-label="Views" data-testid="activity-bar">
      {listed.map(({ id, title, icon }) => (
        <ActivityBarItem
          key={id}
          viewId={id}
          icon={icon}
          label={title}
          place={places[id] ?? "behind"}
          active={active === id}
          bar={mobile ? "bottom" : "side"}
          {...(id === "explorer" && !mobile && { kbd: ["Ctrl", "B"] })}
          onClick={() => layout.press(id)}
        />
      ))}
      {!mobile && <BurnMark />}
    </nav>
  );
}
