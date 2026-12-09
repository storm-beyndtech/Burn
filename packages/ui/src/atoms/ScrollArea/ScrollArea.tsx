import * as Radix from "@radix-ui/react-scroll-area";
import type { ComponentPropsWithoutRef } from "react";
import styles from "./ScrollArea.module.css";

export type ScrollAreaProps = Omit<ComponentPropsWithoutRef<"div">, "dir"> & {
  /** Which scrollbars it can show. */
  axis?: "y" | "x" | "both";
};

export function ScrollArea({ axis = "y", className, children, ...props }: ScrollAreaProps) {
  const vertical = axis === "y" || axis === "both";
  const horizontal = axis === "x" || axis === "both";
  return (
    <Radix.Root
      type="auto"
      data-testid="scroll-area"
      data-axis={axis}
      {...props}
      className={className ? `${styles.root} ${className}` : styles.root}
    >
      {/* Focusable so the region scrolls from the keyboard (arrows, Page Up/Down, Home/End). */}
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be focusable (WCAG 2.1.1, axe scrollable-region-focusable). */}
      <Radix.Viewport className={styles.viewport} tabIndex={0}>
        {children}
      </Radix.Viewport>
      {vertical && (
        <Radix.Scrollbar className={styles.scrollbar} orientation="vertical">
          <Radix.Thumb className={styles.thumb} data-testid="scroll-area-thumb" />
        </Radix.Scrollbar>
      )}
      {horizontal && (
        <Radix.Scrollbar className={styles.scrollbar} orientation="horizontal">
          <Radix.Thumb className={styles.thumb} data-testid="scroll-area-thumb" />
        </Radix.Scrollbar>
      )}
      {axis === "both" && <Radix.Corner />}
    </Radix.Root>
  );
}
