import type { SizeToken } from "@burn/tokens";
import type { CSSProperties } from "react";
import styles from "./Skeleton.module.css";

export type SkeletonProps = {
  /** How wide, as a CSS width. The last of several lines is shorter. */
  width?: string;
  /** How tall each line is: a size token, by name. */
  height?: SizeToken;
  lines?: number;
  className?: string;
};

/** `rowHeight` is `--row-height` in CSS. */
const variable = (token: SizeToken) =>
  `var(--${token.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)})`;

/** Grey bars where text will be. It says nothing to a screen reader: LoadingState does that. */
export function Skeleton({
  width = "100%",
  height = "iconSm",
  lines = 1,
  className,
}: SkeletonProps) {
  const size = { "--width": width, "--height": variable(height) } as CSSProperties;
  return (
    <span
      data-testid="skeleton"
      aria-hidden
      className={[styles.root, className].filter(Boolean).join(" ")}
      style={size}
    >
      {Array.from({ length: lines }, (_, line) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the lines are alike and never move
        <span key={line} className={styles.line} />
      ))}
    </span>
  );
}
