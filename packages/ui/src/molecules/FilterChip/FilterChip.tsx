import type { IconName } from "@burn/icons";
import { useEffect, useState } from "react";
import { Icon } from "../../atoms/Icon";
import { IconButton } from "../../atoms/IconButton";
import styles from "./FilterChip.module.css";

export type FilterChipProps = {
  /** What the filter keeps: a time window, an entity or a tag. */
  label: string;
  onRemove: () => void;
  /** A role from `@burn/icons` before the label, for the filter's kind. */
  icon?: IconName;
  className?: string;
};

/** A removable filter, in the replay's layer-toggle look when on (`.ws-layers button[aria-pressed="true"]`). */
export function FilterChip({ label, onRemove, icon, className }: FilterChipProps) {
  // Active while the remove button is held: a pointer press, or Space before it is let go.
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!active) return;
    const release = () => setActive(false);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  }, [active]);

  return (
    <span
      data-testid="filter-chip"
      data-active={active ? "" : undefined}
      className={[styles.root, className].filter(Boolean).join(" ")}
      onPointerDownCapture={() => setActive(true)}
      onKeyDownCapture={(event) => event.key === " " && setActive(true)}
      onKeyUpCapture={() => setActive(false)}
      onBlurCapture={() => setActive(false)}
    >
      {icon && <Icon name={icon} size="sm" className={styles.icon as string} />}
      <span className={styles.label}>{label}</span>
      <IconButton
        icon="close"
        label={`Remove ${label}`}
        size="sm"
        onClick={onRemove}
        className={styles.remove as string}
      />
    </span>
  );
}
