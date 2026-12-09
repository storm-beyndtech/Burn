import type { ComponentPropsWithoutRef } from "react";
import styles from "./Separator.module.css";

export type SeparatorProps = Omit<ComponentPropsWithoutRef<"hr">, "children"> & {
  orientation: "horizontal" | "vertical";
  /** Space at both ends of the rule, in steps of the space scale (`--space-0` to `--space-2`). */
  inset?: 0 | 1 | 2;
};

const insets = [styles.inset0, styles.inset1, styles.inset2];

export function Separator({ orientation, inset = 0, className, ...props }: SeparatorProps) {
  const classes = [styles.root, styles[orientation], insets[inset], className]
    .filter(Boolean)
    .join(" ");
  return (
    <hr data-testid="separator" aria-orientation={orientation} {...props} className={classes} />
  );
}
