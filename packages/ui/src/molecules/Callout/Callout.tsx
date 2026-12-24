import type { IconName } from "@burn/icons";
import type { ReactNode } from "react";
import { Icon, type IconProps } from "../../atoms/Icon";
import { Text } from "../../atoms/Text";
import styles from "./Callout.module.css";

export type CalloutProps = {
  /** `missing` is for a receipt that isn't there: dashed, as every missing receipt is. */
  tone: "info" | "warning" | "danger" | "missing";
  title?: string;
  children: ReactNode;
  className?: string;
};

type Mark = { icon: IconName; tone: NonNullable<IconProps["tone"]>; label: string };

// Info is quiet, not blue: colour is kept for what needs acting on.
const marks: Record<CalloutProps["tone"], Mark> = {
  info: { icon: "info", tone: "default", label: "Note" },
  warning: { icon: "warning", tone: "warning", label: "Warning" },
  danger: { icon: "error", tone: "danger", label: "Danger" },
  missing: { icon: "receipt", tone: "danger", label: "Missing receipt" },
};

/** A note set apart from the words around it. The icon says which kind, to the eye and the ear. */
export function Callout({ tone, title, children, className }: CalloutProps) {
  return (
    <div
      data-testid="callout"
      data-tone={tone}
      role="note"
      className={[styles.root, styles[tone], className].filter(Boolean).join(" ")}
    >
      <Icon name={marks[tone].icon} tone={marks[tone].tone} label={marks[tone].label} />
      <div className={styles.words}>
        {title && (
          <Text as="p" size="md" weight="semibold" className={styles.title}>
            {title}
          </Text>
        )}
        <Text as="div" size="md" className={styles.body}>
          {children}
        </Text>
      </div>
    </div>
  );
}
