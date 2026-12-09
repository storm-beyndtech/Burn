import { Surface, Text } from "@burn/ui";
import styles from "./TitleBar.module.css";

/**
 * The fixed top bar, ported from the replay's `.ws-title` (BW-02-14). The replay shows the case id
 * in mono and the case question in the editorial face; until a case opens (M4) the question slot
 * holds the product name. Breadcrumbs, palette trigger, mode switch and layout menu arrive later.
 */
export function TitleBar() {
  return (
    <Surface level={0} as="header" className={styles.root} data-testid="titlebar">
      <Text size="lg" weight="semibold" truncate className={styles.question}>
        Burn Workstation
      </Text>
    </Surface>
  );
}
