import type { ReactNode } from "react";
import styles from "./Badge.module.css";

export type BadgeTone = "neutral" | "accent" | "danger" | "warning" | "success";

export type BadgeProps = {
  /** `accent` is the replay's count pill: ember. The status tones sit on their own fills. */
  tone?: BadgeTone;
  /** A short count or label: a number, or a word or two. */
  children: ReactNode;
  className?: string;
};

/** A small count or label, ported from the replay rail's count pill (`.ws-icon b`). */
export function Badge({ tone = "neutral", children, className }: BadgeProps) {
  const classes = [styles.root, styles[tone], className].filter(Boolean).join(" ");
  return (
    <span data-testid="badge" data-tone={tone} className={classes}>
      {children}
    </span>
  );
}
