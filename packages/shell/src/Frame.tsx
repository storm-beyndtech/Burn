import { ActivityBar } from "./chrome/ActivityBar";
import { StatusBar } from "./chrome/StatusBar";
import { Workspace } from "./chrome/Workspace";
import styles from "./Frame.module.css";
import { useMobileLayout } from "./layout/mobile";
import type { ViewsRegistry } from "./registries/views";

export interface FrameProps {
  /** The views the Workspace renders; a placeholder for each view in the default arrangement by default. */
  views?: ViewsRegistry;
}

/**
 * The fixed frame: the bars, with the Workspace between them (08-guardrails, "The frame"). The
 * TitleBar joins it when it has controls to hold (BW-07-10).
 * Under `bp-mobile` it carries `data-layout="mobile"`, which the bars read (BW-02-10).
 */
export function Frame({ views }: FrameProps = {}) {
  const mobile = useMobileLayout();
  return (
    <div className={styles.root} data-testid="frame" data-layout={mobile ? "mobile" : undefined}>
      <ActivityBar />
      <Workspace {...(views && { views })} />
      <StatusBar />
    </div>
  );
}
