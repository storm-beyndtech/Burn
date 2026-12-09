import { Surface } from "@burn/ui";
import styles from "./StatusBar.module.css";

/** The fixed bottom row in the voice of the replay's `.ws-status` mono line (BW-02-14). StatusBarItem entries arrive with BW-03-C04. */
export function StatusBar() {
  return <Surface level={0} as="footer" className={styles.root} data-testid="statusbar" />;
}
