import { ActivityBar } from "./chrome/ActivityBar";
import { StatusBar } from "./chrome/StatusBar";
import { TitleBar } from "./chrome/TitleBar";
import { Workspace } from "./chrome/Workspace";
import styles from "./Frame.module.css";

/** The fixed frame: three bars, with the Workspace between them (08-guardrails, "The frame"). */
export function Frame() {
  return (
    <div className={styles.root} data-testid="frame">
      <TitleBar />
      <ActivityBar />
      <Workspace />
      <StatusBar />
    </div>
  );
}
