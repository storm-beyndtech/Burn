import type { ReactNode } from "react";
import styles from "./VizTooltip.module.css";

export type VizTooltipRow = {
  label: string;
  /** Shown in Mono, tabular: an amount, an address, a time. */
  value: ReactNode;
};

export type VizTooltipProps = {
  rows: readonly VizTooltipRow[];
  /** The pointer, in pixels from the chart's top-left corner. The readout sits just below right. */
  x: number;
  y: number;
  className?: string;
};

/** The hover readout for every chart: label and value rows, the same layout in every view. */
export function VizTooltip({ rows, x, y, className }: VizTooltipProps) {
  return (
    <div
      role="status"
      data-testid="viz-tooltip"
      className={[styles.root, className].filter(Boolean).join(" ")}
      style={{ transform: `translate(${Math.round(x)}px, ${Math.round(y)}px)` }}
    >
      <dl className={styles.rows}>
        {rows.map((row) => (
          <div key={row.label} className={styles.row}>
            <dt className={styles.label}>{row.label}</dt>
            <dd className={styles.value}>{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
