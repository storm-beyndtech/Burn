import type { ColorToken } from "@burn/tokens";
import { Swatch } from "../../atoms/Swatch";
import styles from "./Legend.module.css";

export type LegendItem = {
  label: string;
  /** The colour the view draws this item in. */
  token: ColorToken;
  /** A node is a circle or square; an edge or tier is a line, and one only reported is dashes. */
  shape: "square" | "circle" | "line" | "dashes";
};

export type LegendProps = {
  items: readonly LegendItem[];
  className?: string;
};

/** A key for the colours and shapes a viz view draws. */
export function Legend({ items, className }: LegendProps) {
  return (
    <ul
      aria-label="Legend"
      data-testid="legend"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      {items.map((item) => (
        <li key={`${item.token}:${item.label}`} className={styles.item}>
          <Swatch
            token={item.token}
            shape={item.shape}
            size="sm"
            className={styles.swatch as string}
          />
          <span className={styles.label}>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}
