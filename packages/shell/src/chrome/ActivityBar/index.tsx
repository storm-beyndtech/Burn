import { Surface } from "@burn/ui";
import styles from "./ActivityBar.module.css";

/** The fixed view rail. ActivityBarItem entries arrive with BW-05-C16. */
export function ActivityBar() {
  return (
    <Surface
      level={1}
      as="nav"
      aria-label="Views"
      className={styles.root}
      data-testid="activitybar"
    />
  );
}
