import { ActivityBar } from "./chrome/ActivityBar";
import { StatusBar } from "./chrome/StatusBar";
import { TitleBar } from "./chrome/TitleBar";
import { Workspace } from "./chrome/Workspace";
import styles from "./Frame.module.css";
import { useMobileLayout } from "./layout/mobile";

/**
 * The fixed frame: three bars, with the Workspace between them (08-guardrails, "The frame").
 * Under `bp-mobile` it carries `data-layout="mobile"`, which the bars read (BW-02-10).
 */
export function Frame() {
  const mobile = useMobileLayout();
  return (
    <div className={styles.root} data-testid="frame" data-layout={mobile ? "mobile" : undefined}>
      <TitleBar />
      <ActivityBar />
      <Workspace />
      <StatusBar />
    </div>
  );
}
