import type { ColorToken } from "@burn/tokens";
import type { CSSProperties } from "react";
import styles from "./Swatch.module.css";

export type SwatchProps = {
  /** The colour token to show. The swatch reads it from the theme in scope. */
  token: ColorToken;
  size?: "sm" | "md";
  shape?: "square" | "circle" | "line" | "dashes";
  className?: string;
};

/** `surface0` → `var(--surface-0)`, the way the tokens build names variables. */
export const tokenVar = (token: ColorToken) =>
  `var(--${token.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`).replace(/([a-z])(\d+)$/, "$1-$2")})`;

/** A colour sample. Decorative: the name next to it carries the meaning. */
export function Swatch({ token, size = "md", shape = "square", className }: SwatchProps) {
  const classes = [styles.root, styles[size], styles[shape], className].filter(Boolean).join(" ");
  const style = { "--swatch-color": tokenVar(token) } as CSSProperties;
  return (
    <span
      data-testid="swatch"
      data-token={token}
      aria-hidden="true"
      className={classes}
      style={style}
    />
  );
}
