import * as Radix from "@radix-ui/react-scroll-area";
import type { ComponentPropsWithoutRef, Ref } from "react";
import styles from "./ScrollArea.module.css";

export type ScrollAreaProps = Omit<ComponentPropsWithoutRef<"div">, "dir"> & {
  /** Which scrollbars it can show. */
  axis?: "y" | "x" | "both";
  /** The element that scrolls, to read or set its place. */
  viewportRef?: Ref<HTMLDivElement>;
  /** What else that element is, e.g. a `tree` with its own keys. It has the focus of the region. */
  viewport?: ComponentPropsWithoutRef<"div">;
};

/** Scrolls what is in it. Its bars show only while the pointer is over it. */
export function ScrollArea({
  axis = "y",
  viewportRef,
  viewport,
  className,
  children,
  ...props
}: ScrollAreaProps) {
  const vertical = axis === "y" || axis === "both";
  const horizontal = axis === "x" || axis === "both";
  return (
    <Radix.Root
      type="hover"
      data-testid="scroll-area"
      data-axis={axis}
      {...props}
      className={className ? `${styles.root} ${className}` : styles.root}
    >
      {/* Focusable so the region scrolls from the keyboard (arrows, Page Up/Down, Home/End). */}
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be focusable (WCAG 2.1.1, axe scrollable-region-focusable). */}
      <Radix.Viewport
        ref={viewportRef}
        tabIndex={0}
        {...viewport}
        className={viewport?.className ?? (styles.viewport as string)}
      >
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
