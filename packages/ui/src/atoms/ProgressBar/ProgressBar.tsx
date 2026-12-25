import type { CSSProperties } from "react";
import styles from "./ProgressBar.module.css";

export type ProgressBarProps = {
  /** How much is done, 0 to 1. Leave it out when nobody knows: the bar then only says it is working. */
  value?: number;
  /** What is progressing. A screen reader says it; put it in words beside the bar too. */
  label: string;
  className?: string;
};

/** How far something is, or that it is going. */
export function ProgressBar({ value, label, className }: ProgressBarProps) {
  const known = value !== undefined && Number.isFinite(value);
  const done = known ? Math.min(1, Math.max(0, value)) : undefined;
  return (
    <div
      role="progressbar"
      data-testid="progress-bar"
      aria-label={label}
      {...(done !== undefined && {
        // Never 100 before it is: a bar that says done while work goes on is wrong.
        "aria-valuenow": Math.floor(done * 100),
        "aria-valuemin": 0,
        "aria-valuemax": 100,
        style: { "--done": done } as CSSProperties,
      })}
      data-state={done === undefined ? "loading" : done === 1 ? "complete" : "default"}
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <span className={styles.bar} />
    </div>
  );
}
