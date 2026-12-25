import type { ReactNode } from "react";
import { Text } from "../../atoms/Text";
import styles from "./PaneHeader.module.css";

export type PaneHeaderProps = {
  title: string;
  /** A path, a count or a state, on the same line in the muted tone. */
  subtitle?: ReactNode;
  /** A Toolbar, at the end of the row. */
  toolbar?: ReactNode;
  className?: string;
};

/** What a pane shows, and what can be done with it. Not a `header`: a screen has many panes, and one banner. */
export function PaneHeader({ title, subtitle, toolbar, className }: PaneHeaderProps) {
  return (
    <div data-testid="pane-header" className={[styles.root, className].filter(Boolean).join(" ")}>
      <div className={styles.words}>
        <Text as="h2" size="lg" weight="semibold" truncate className={styles.title as string}>
          {title}
        </Text>
        {subtitle !== undefined && (
          <Text size="sm" tone="muted" truncate className={styles.subtitle as string}>
            {subtitle}
          </Text>
        )}
      </div>
      {toolbar && <div className={styles.toolbar}>{toolbar}</div>}
    </div>
  );
}
