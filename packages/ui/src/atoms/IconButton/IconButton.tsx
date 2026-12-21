import type { IconName } from "@burn/icons";
import type { MouseEvent } from "react";
import { Icon } from "../Icon";
import { Tooltip } from "../Tooltip";
import styles from "./IconButton.module.css";

export type IconButtonProps = {
  icon: IconName;
  /** Required: it is the button's accessible name and its tooltip. */
  label: string;
  /** Keys that do the same thing, shown in the tooltip, e.g. `["Ctrl", "B"]`. */
  kbd?: string[];
  size?: "sm" | "md";
  /** Set for a toggle: the button reports `aria-pressed` and shows its on state. */
  pressed?: boolean;
  /** Busy: the button stays focusable but does nothing, and says it is busy. */
  loading?: boolean;
  /** Unavailable: it stays focusable so its tooltip can still be read, and does nothing. */
  disabled?: boolean;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  className?: string;
};

/**
 * A square, icon-only button, ported from the replay's `.ws-icon`: muted at rest, the foreground
 * on the hover fill when pointed at or on.
 */
export function IconButton({
  icon,
  label,
  kbd,
  size = "md",
  pressed,
  loading = false,
  disabled = false,
  onClick,
  className,
}: IconButtonProps) {
  const inert = disabled || loading;
  const classes = [styles.root, styles[size], className].filter(Boolean).join(" ");
  return (
    <Tooltip content={label} {...(kbd && { kbd })}>
      <button
        type="button"
        data-testid="icon-button"
        className={classes}
        aria-label={label}
        aria-pressed={pressed}
        aria-disabled={inert || undefined}
        aria-busy={loading || undefined}
        data-loading={loading || undefined}
        onClick={(event) => {
          if (inert) {
            event.preventDefault();
            return;
          }
          onClick?.(event);
        }}
      >
        <Icon name={icon} size={size === "sm" ? "sm" : "md"} className={styles.icon as string} />
      </button>
    </Tooltip>
  );
}
