import type { ReactNode } from "react";
import { Text } from "../../atoms/Text";
import { CopyableValue } from "../CopyableValue";
import styles from "./PropertyRow.module.css";

export type PropertyRowProps = {
  label: string;
  /** Any atom, or text. Nothing at all shows as "none". */
  children?: ReactNode;
  /** Adds a copy button, which copies this. */
  copyValue?: string;
  className?: string;
};

const nothing = (children: ReactNode) =>
  children === undefined || children === null || children === false || children === "";

/** One property. It is a `dt` and a `dd`, so it goes in a `dl`. */
export function PropertyRow({ label, children, copyValue, className }: PropertyRowProps) {
  const empty = nothing(children);
  let value: ReactNode = (
    <Text size="sm" {...(empty && { tone: "faint" as const })}>
      {empty ? "none" : children}
    </Text>
  );
  if (!empty && copyValue !== undefined) {
    value = <CopyableValue value={copyValue} display={value} />;
  }
  return (
    <div
      data-testid="property-row"
      data-empty={empty ? "" : undefined}
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <Text as="dt" size="sm" tone="muted" className={styles.label as string}>
        {label}
      </Text>
      <dd className={styles.value}>{value}</dd>
    </div>
  );
}
