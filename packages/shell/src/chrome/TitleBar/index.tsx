import { Surface, Text } from "@burn/ui";
import styles from "./TitleBar.module.css";

/** The fixed top bar. Case name, breadcrumbs, palette trigger, mode switch and layout menu arrive through later concern tickets. */
export function TitleBar() {
  return (
    <Surface level={1} as="header" className={styles.root} data-testid="titlebar">
      <Text size="sm" weight="semibold" truncate>
        Burn Workstation
      </Text>
    </Surface>
  );
}
