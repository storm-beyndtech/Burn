import type { ReactNode } from "react";
import { Icon } from "../../atoms/Icon";
import styles from "./SectionHeader.module.css";

export type SectionHeaderProps = {
  title: string;
  /** Closed, the chevron points right and `aria-expanded` is false. */
  collapsed?: boolean;
  onToggle: () => void;
  /** Buttons for the section, at the end of the row; outside the toggle. */
  actions?: ReactNode;
  /** How many items the section holds. */
  count?: number;
  /** The id of the section body, for `aria-controls`. */
  controls?: string;
  className?: string;
};

/** A collapsible header for sidebar and inspector sections, after the replay's drawer headings. */
export function SectionHeader({
  title,
  collapsed = false,
  onToggle,
  actions,
  count,
  controls,
  className,
}: SectionHeaderProps) {
  return (
    <div
      data-testid="section-header"
      data-collapsed={collapsed ? "" : undefined}
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <h3 className={styles.heading}>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={!collapsed}
          {...(controls && { "aria-controls": controls })}
          onClick={onToggle}
        >
          <span className={styles.title}>{title}</span>
          <Icon
            name={collapsed ? "chevron-right" : "chevron-down"}
            size="sm"
            className={styles.chevron as string}
          />
          {count !== undefined && (
            <span className={styles.count}>{count.toLocaleString("en-US")}</span>
          )}
        </button>
      </h3>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}
