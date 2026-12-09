import type { ComponentPropsWithoutRef } from "react";
import styles from "./Mono.module.css";

export type MonoProps = ComponentPropsWithoutRef<"span"> & {
  size: "xs" | "sm" | "md";
  /** The same tones as Text. */
  tone?: "default" | "muted" | "faint" | "accent" | "danger" | "success";
};

export function Mono({ size, tone = "default", className, ...props }: MonoProps) {
  const classes = [styles.root, styles[size], styles[tone], className].filter(Boolean).join(" ");
  return <span data-testid="mono" {...props} className={classes} />;
}
