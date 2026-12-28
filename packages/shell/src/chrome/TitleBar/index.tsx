import { Icon, Kbd, Surface, Text } from "@burn/ui";
import styles from "./TitleBar.module.css";

export type TitleBarProps = {
  /** What the case calls itself. Nothing stands in for it while it isn't known. */
  title?: string;
  /** The keys that open the same. */
  kbd: readonly string[];
  onFind: () => void;
};

/**
 * The row over everything (BW-07-10), after the replay's `.ws-title`: which case this is, and the
 * way to anything in it. What is open says so on its own tab, so it isn't said again here.
 */
export function TitleBar({ title, kbd, onFind }: TitleBarProps) {
  return (
    <Surface level={0} as="header" className={styles.root} data-testid="titlebar">
      {title !== undefined && (
        <Text as="h1" size="lg" weight="semibold" truncate className={styles.title} title={title}>
          {title}
        </Text>
      )}
      <button type="button" className={styles.find} aria-haspopup="dialog" onClick={onFind}>
        <Icon name="search" size="sm" />
        <span className={styles.words}>Find a file or a command</span>
        <span className={styles.keys}>
          <Kbd keys={kbd} />
        </span>
      </button>
    </Surface>
  );
}
