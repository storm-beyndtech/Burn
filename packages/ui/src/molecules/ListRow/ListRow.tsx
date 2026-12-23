import type { IconName } from "@burn/icons";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { Icon } from "../../atoms/Icon";
import { Text } from "../../atoms/Text";
import styles from "./ListRow.module.css";

export type ListRowProps = Omit<ComponentPropsWithoutRef<"button">, "children" | "type"> & {
  icon?: IconName;
  /** What it is, on one line. */
  primary: ReactNode;
  /** One muted line under it. */
  secondary?: ReactNode;
  /** A count, a time or an amount, at the end of the row. */
  meta?: ReactNode;
  /** The row whose item is shown now. */
  selected?: boolean;
  /** Unavailable: it stays focusable, so it can still be read, and does nothing. */
  disabled?: boolean;
};

/** A row of a list: the replay's `.ws-link`, with the ember edge of its open case when selected. */
export function ListRow({
  icon,
  primary,
  secondary,
  meta,
  selected = false,
  disabled = false,
  onClick,
  className,
  ...props
}: ListRowProps) {
  return (
    <button
      data-testid="list-row"
      {...props}
      type="button"
      className={[styles.root, className].filter(Boolean).join(" ")}
      aria-current={selected || undefined}
      aria-disabled={disabled || undefined}
      onClick={(event) => {
        if (disabled) event.preventDefault();
        else onClick?.(event);
      }}
    >
      {icon && <Icon name={icon} size="sm" />}
      <span className={styles.words}>
        <Text size="md" truncate>
          {primary}
        </Text>
        {secondary !== undefined && (
          <Text size="sm" tone="muted" truncate>
            {secondary}
          </Text>
        )}
      </span>
      {meta !== undefined && <span className={styles.meta}>{meta}</span>}
    </button>
  );
}
