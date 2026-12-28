import { ActivityBarItem } from "@burn/ui";
import { useSyncExternalStore } from "react";
import { defaultArrangement } from "../../layout/default-arrangement";
import type { Layout } from "../../layout/layout";
import type { ViewsRegistry } from "../../registries/views";
import styles from "./ActivityBar.module.css";
import { BurnMark } from "./BurnMark";

const waits = new Set(defaultArrangement.left.views.filter(({ away }) => away).map(({ id }) => id));

/**
 * Every view of the case, on screen or not (BW-07-13), with the one in use marked: down the left side, or along the bottom on a
 * phone. The right side's views aren't in it: they come with what is selected.
 */
export function ActivityBar({
  layout,
  views,
  mobile,
  onPress = layout.press,
}: {
  layout: Layout;
  views: ViewsRegistry;
  mobile: boolean;
  /** A click on a view's item. */
  onPress?: (id: string) => void;
}) {
  const { places, active } = useSyncExternalStore(layout.subscribe, layout.getState);
  const listed = useSyncExternalStore(views.subscribe, views.list).filter(
    ({ defaultPlacement }) => defaultPlacement !== "right",
  );
  // The left side shows one view at a time, so the others there are behind it, not put away. One
  // that waits to be asked for is never put away: nothing of a case is missing while it isn't open.
  const left = listed.some(
    ({ id, defaultPlacement }) => defaultPlacement === "left" && places[id] === "shown",
  );
  const placeOf = ({ id, defaultPlacement }: (typeof listed)[number]) =>
    places[id] === "hidden" && (waits.has(id) || (left && defaultPlacement === "left"))
      ? "behind"
      : (places[id] ?? "behind");
  return (
    <nav className={styles.root} aria-label="Views" data-testid="activity-bar">
      {listed.map((view) => {
        const { id, title, icon } = view;
        return (
          <ActivityBarItem
            key={id}
            viewId={id}
            icon={icon}
            label={title}
            place={placeOf(view)}
            active={active === id}
            bar={mobile ? "bottom" : "side"}
            {...(id === "explorer" && !mobile && { kbd: ["Ctrl", "B"] })}
            {...(id === "search" && !mobile && { kbd: ["Ctrl", "Shift", "F"] })}
            onClick={() => onPress(id)}
          />
        );
      })}
      {!mobile && <BurnMark />}
    </nav>
  );
}
