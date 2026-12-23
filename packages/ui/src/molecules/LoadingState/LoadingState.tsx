import { motion } from "@burn/tokens";
import { useEffect, useState } from "react";
import { Skeleton } from "../../atoms/Skeleton";
import { Text } from "../../atoms/Text";
import styles from "./LoadingState.module.css";

export type LoadingStateProps = {
  /** How many rows to hold the place of. */
  rows?: number;
  /** What is loading. */
  label?: string;
  className?: string;
};

// Uneven, as real rows are; the same every time.
const widths = ["72%", "54%", "83%", "61%", "76%", "48%"];
const delay = Number.parseFloat(motion.loadingDelay);

/** Skeleton rows while a pane loads. The label waits, so what loads fast is never announced. */
export function LoadingState({ rows = 4, label = "Loading", className }: LoadingStateProps) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), delay);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div
      data-testid="loading-state"
      role="status"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <Text as="p" size="sm" tone="muted" className={styles.label as string}>
        {late && label}
      </Text>
      {Array.from({ length: rows }, (_, row) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the rows are alike and never move
        <Skeleton key={row} width={widths[row % widths.length] as string} />
      ))}
    </div>
  );
}
