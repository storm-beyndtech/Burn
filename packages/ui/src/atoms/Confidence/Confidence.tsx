import { VisuallyHidden } from "../VisuallyHidden";
import styles from "./Confidence.module.css";

export type ConfidenceProps = {
  /** From 0 to 1, as the case gives it. Null, or anything else, shows as not stated. */
  value: number | null;
  size?: "sm" | "md";
  className?: string;
};

const STEPS = [1, 2, 3, 4];

/** How sure a claim is: two digits, and a bar of four steps. Cut, never rounded up. */
export function Confidence({ value, size = "sm", className }: ConfidenceProps) {
  const classes = [styles.root, styles[size], className].filter(Boolean).join(" ");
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
