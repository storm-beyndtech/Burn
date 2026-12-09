import { Surface } from "@burn/ui";
import styles from "./ActivityBar.module.css";

/** The fixed view rail, ported from the replay's `.ws-rail` (BW-02-14). ActivityBarItem entries arrive with BW-07-C13. */
export function ActivityBar() {
  return (
    <Surface
      level={0}
      as="nav"
      aria-label="Views"
      className={styles.root}
      data-testid="activitybar"
    />
  );
}
