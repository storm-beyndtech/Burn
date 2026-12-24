import { VisuallyHidden } from "../VisuallyHidden";
import styles from "./Confidence.module.css";

/** How sure the case says it is, as it says it: from 0 to 1, or in a word. */
export type StatedConfidence = number | "high" | "medium" | "low";

export type ConfidenceProps = {
  /** Null, or a number outside 0 to 1, shows as not stated. */
  value: StatedConfidence | null;
  size?: "sm" | "md";
  className?: string;
};

const STEPS = [1, 2, 3, 4];

/**
 * How sure a claim is: two digits, and a bar of four steps. Cut, never rounded up. A word stays the
 * case's word, with no bar: nobody said what number it stands for.
 */
export function Confidence({ value, size = "sm", className }: ConfidenceProps) {
  const classes = [styles.root, styles[size], className].filter(Boolean).join(" ");
  if (typeof value === "string") {
    return (
      <span data-testid="confidence" className={classes}>
        <VisuallyHidden>Confidence </VisuallyHidden>
        {value}
      </span>
    );
  }
  if (value === null || !(value >= 0 && value <= 1)) {
    return (
      <span data-testid="confidence" data-empty="" className={`${classes} ${styles.empty}`}>
        <VisuallyHidden>Confidence </VisuallyHidden>
        not stated
      </span>
    );
  }
  // 0.29 * 100 is 28.999…: a hair is added so the cut falls where the digits say.
  const hundredths = Math.floor(value * 100 + 1e-9);
  const filled = Math.ceil(hundredths / 25);
  return (
    <span data-testid="confidence" className={classes}>
      <VisuallyHidden>Confidence </VisuallyHidden>
      {(hundredths / 100).toFixed(2)}
      <span className={styles.bar} aria-hidden="true">
        {STEPS.map((step) => (
          <span key={step} className={styles.step} data-on={step <= filled ? "" : undefined} />
        ))}
      </span>
    </span>
  );
}
