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
 * The fixed frame: the Workspace over the StatusBar (08-guardrails, "The frame"). The ActivityBar
 * and the TitleBar join it when they have something to hold (BW-07-13, BW-07-10).
 * Under `bp-mobile` it carries `data-layout="mobile"`, which the bars read (BW-02-10).
 */
export function Frame({ views }: FrameProps = {}) {
  const mobile = useMobileLayout();
  return (
    <div className={styles.root} data-testid="frame" data-layout={mobile ? "mobile" : undefined}>
      <Workspace {...(views && { views })} />
      <StatusBar />
    </div>
  );
}
