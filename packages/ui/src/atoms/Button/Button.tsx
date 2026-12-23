import type { IconName } from "@burn/icons";
import type { ComponentPropsWithoutRef } from "react";
import { Icon } from "../Icon";
import styles from "./Button.module.css";

export type ButtonProps = Omit<ComponentPropsWithoutRef<"button">, "type"> & {
  /** `primary` is the one thing to do here; at most one is in view. */
  variant: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  iconStart?: IconName;
  iconEnd?: IconName;
  /** Busy: the button stays focusable but does nothing, and says it is busy. */
  loading?: boolean;
  /** Unavailable: it stays focusable, so it can still be found and read, and does nothing. */
  disabled?: boolean;
};

/** A text button. `secondary` is the replay's `.ws-pane__action`. */
export function Button({
  variant,
  size = "md",
  iconStart,
  iconEnd,
  loading = false,
  disabled = false,
  onClick,
  className,
  children,
  ...props
}: ButtonProps) {
  const inert = disabled || loading;
  const icon = { size: "sm", className: styles.icon as string } as const;
  return (
    <button
      data-testid="button"
      {...props}
      type="button"
      className={[styles.root, styles[variant], styles[size], className].filter(Boolean).join(" ")}
      aria-disabled={inert || undefined}
      aria-busy={loading || undefined}
      data-loading={loading || undefined}
      onClick={(event) => {
        if (inert) event.preventDefault();
        else onClick?.(event);
      }}
    >
      {iconStart && <Icon name={iconStart} {...icon} />}
      <span className={styles.label}>{children}</span>
      {iconEnd && <Icon name={iconEnd} {...icon} />}
    </button>
  );
}
