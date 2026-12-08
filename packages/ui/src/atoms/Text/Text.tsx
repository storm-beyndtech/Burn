import type { ComponentPropsWithoutRef, ElementType } from "react";
import styles from "./Text.module.css";

export type TextProps = ComponentPropsWithoutRef<"span"> & {
  /** A step on the type scale; there are no free font sizes. */
  size: "xs" | "sm" | "md" | "lg" | "h2" | "h1";
  weight?: "regular" | "semibold";
  tone?: "default" | "muted" | "faint" | "accent" | "danger" | "success";
  /** One line with an end ellipsis. */
  truncate?: boolean;
  /** The element to render. Defaults to `span`. */
  as?: ElementType;
};

export function Text({
  size,
  weight = "regular",
  tone = "default",
  truncate = false,
  as: Element = "span",
  className,
  ...props
}: TextProps) {
  const classes = [
    styles.root,
    styles[size],
    styles[weight],
    styles[tone],
    truncate && styles.truncate,
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return <Element data-testid="text" {...props} className={classes} />;
}
