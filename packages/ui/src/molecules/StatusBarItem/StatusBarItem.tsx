import type { IconName } from "@burn/icons";
import type { ComponentPropsWithoutRef, MouseEventHandler, ReactNode } from "react";
import { Icon } from "../../atoms/Icon";
import { Tooltip } from "../../atoms/Tooltip";
import styles from "./StatusBarItem.module.css";

export type StatusBarItemProps = Omit<
  ComponentPropsWithoutRef<"button">,
  "children" | "onClick" | "type"
> & {
  /** A role from `@burn/icons`, drawn small before the text. */
  icon?: IconName;
  /** The text: a few words or a count. */
  children: ReactNode;
  /** Shown on hover, and on focus when the item is clickable. */
  tooltip?: ReactNode;
  /** Given, the item is a button; without it, a plain read-out. */
  onClick?: MouseEventHandler<HTMLButtonElement>;
};

/** Icon plus text in the status bar, in the replay's muted mono line; optionally clickable. */
export function StatusBarItem({
  icon,
  children,
  tooltip,
  onClick,
  className,
  ...props
}: StatusBarItemProps) {
  const classes = className ? `${styles.root} ${className}` : styles.root;
  const body = (
    <>
      {icon && <Icon name={icon} size="sm" />}
      <span className={styles.label}>{children}</span>
    </>
  );
  const item = onClick ? (
    <button
      type="button"
      data-testid="status-bar-item"
      {...props}
      onClick={onClick}
      className={classes}
    >
      {body}
    </button>
  ) : (
    <span data-testid="status-bar-item" {...props} className={classes}>
      {body}
    </span>
  );
  return tooltip ? <Tooltip content={tooltip}>{item}</Tooltip> : item;
}
