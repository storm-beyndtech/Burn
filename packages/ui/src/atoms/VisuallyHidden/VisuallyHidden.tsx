import * as Radix from "@radix-ui/react-visually-hidden";
import type { ReactNode } from "react";
import styles from "./VisuallyHidden.module.css";

export type VisuallyHiddenProps = {
  /** Read by screen readers; never shown. */
  children: ReactNode;
};

// Radix applies the 1px clip as an inline style, so no size values live in our CSS.
export function VisuallyHidden({ children }: VisuallyHiddenProps) {
  return (
    <Radix.Root data-testid="visually-hidden" className={styles.root}>
      {children}
    </Radix.Root>
  );
}
