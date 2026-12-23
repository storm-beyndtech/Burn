import type { IconName } from "@burn/icons";
import type { ReactNode } from "react";
import { Button } from "../../atoms/Button";
import { Icon } from "../../atoms/Icon";
import { Text } from "../../atoms/Text";
import styles from "./EmptyState.module.css";

export type EmptyStateProps = {
  icon: IconName;
  /** What isn't here, on one line. */
  title: string;
  /** Why, or how it fills. */
  body?: ReactNode;
  /** The one thing that would fill it. */
  action?: { label: string; onClick: () => void };
  className?: string;
};

/** What a pane says when it has nothing to show, in the replay's muted line at the pane's top. */
export function EmptyState({ icon, title, body, action, className }: EmptyStateProps) {
  return (
    <div data-testid="empty-state" className={[styles.root, className].filter(Boolean).join(" ")}>
      <Icon name={icon} tone="faint" />
      <div className={styles.words}>
        <Text as="p" size="md">
          {title}
        </Text>
        {body !== undefined && (
          <Text as="p" size="md" tone="muted">
            {body}
          </Text>
        )}
        {action && (
          <Button variant="secondary" size="sm" className={styles.action} onClick={action.onClick}>
            {action.label}
          </Button>
        )}
      </div>
    </div>
  );
}
