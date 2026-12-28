import type { IconName } from "@burn/icons";
import { Icon } from "../../atoms/Icon";
import { Tooltip } from "../../atoms/Tooltip";
import styles from "./ActivityBarItem.module.css";

/** What a dragged item carries: the view's id, under this type. */
export const VIEW_DRAG = "application/x-burn-view";

/** Where a view is: on screen, behind another tab, or put away. */
export type ViewPlace = "shown" | "behind" | "hidden";

export type ActivityBarItemProps = {
  viewId: string;
  icon: IconName;
  /** The view's name: the item's tooltip and accessible name. */
  label: string;
  place: ViewPlace;
  /** It is the view in use. One item of a bar is, at most. */
  active?: boolean;
  /** Keys that do the same thing, shown in the tooltip. */
  kbd?: string[];
  /** The bar it stands in: down the side, or along the bottom on a phone. */
  bar?: "side" | "bottom";
  onClick?: () => void;
};

const said: Record<ViewPlace, string> = { shown: "", behind: "", hidden: ", hidden" };

/** One view in the ActivityBar. A click brings it forward; dragged, it goes where it is dropped. */
export function ActivityBarItem({
  viewId,
  icon,
  label,
  place,
  active = false,
  kbd,
  bar = "side",
  onClick,
}: ActivityBarItemProps) {
  return (
    <Tooltip content={label} side={bar === "side" ? "right" : "top"} {...(kbd && { kbd })}>
      <button
        type="button"
        data-testid="activity-bar-item"
        className={styles.root}
        aria-label={`${label}${said[place]}`}
        aria-pressed={place === "shown"}
        {...(active && { "aria-current": true })}
        data-place={place}
        data-bar={bar}
        draggable={bar === "side"}
        onDragStart={(event) => {
          event.dataTransfer.setData(VIEW_DRAG, viewId);
          event.dataTransfer.effectAllowed = "move";
        }}
        onClick={onClick}
      >
        <Icon name={icon} size="activity" className={styles.icon as string} />
        {place === "hidden" && <span className={styles.dot} />}
      </button>
    </Tooltip>
  );
}
