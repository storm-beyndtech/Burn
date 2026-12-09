import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";
import styles from "./Surface.module.css";

export type SurfaceProps = Omit<ComponentPropsWithoutRef<"div">, "children"> & {
  /** Elevation: 0 app background, 1 edge groups, 2 centre content, 3 raised (adds the popover shadow). */
  level: 0 | 1 | 2 | 3;
  /** Draws a `--border-width` line in `--border`. */
  bordered?: boolean;
  /** The element to render. Defaults to `div`. */
  as?: ElementType;
  children?: ReactNode;
};

const levels = [styles.level0, styles.level1, styles.level2, styles.level3];

export function Surface({
  level,
  bordered = false,
  as: Element = "div",
  className,
  children,
  ...props
}: SurfaceProps) {
  const classes = [styles.root, levels[level], bordered && styles.bordered, className]
    .filter(Boolean)
    .join(" ");
  return (
    <Element data-testid="surface" data-level={level} {...props} className={classes}>
      {children}
    </Element>
  );
}
