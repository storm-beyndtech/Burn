import { Surface } from "@burn/ui";
import styles from "./StatusBar.module.css";

/** The fixed bottom row. StatusBarItem entries arrive with BW-03-C04. */
export function StatusBar() {
  return <Surface level={1} as="footer" className={styles.root} data-testid="statusbar" />;
}
