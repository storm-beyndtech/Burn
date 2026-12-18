import { motion, spacing } from "@burn/tokens";
import * as Radix from "@radix-ui/react-tooltip";
import { createContext, type ReactElement, type ReactNode, useContext } from "react";
import styles from "./Tooltip.module.css";

export type TooltipProps = {
  /** What the tooltip says. Keep it to a few words. */
  content: ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  /** Keys that do the same thing, shown after the content, e.g. `["Ctrl", "B"]`. */
  kbd?: string[];
  /** One focusable element: the trigger. */
  children: ReactElement;
};

const delay = Number.parseFloat(motion.tooltipDelay);
const skip = Number.parseFloat(motion.tooltipSkip);
const offset = Number.parseFloat(spacing.space1);

const Shared = createContext(false);

/**
 * Shares the delays between every tooltip inside it: after one opens, the next opens at once
 * until `--tooltip-skip` passes with none open. Mount it once around a region, such as a bar.
 */
export function TooltipProvider({ children }: { children: ReactNode }) {
  return (
    <Radix.Provider delayDuration={delay} skipDelayDuration={skip}>
      <Shared.Provider value={true}>{children}</Shared.Provider>
    </Radix.Provider>
  );
}

/** A short label for a control, shown after `--tooltip-delay` on hover and at once on focus. */
export function Tooltip({ content, side = "top", kbd, children }: TooltipProps) {
  const shared = useContext(Shared);
  const tooltip = (
    <Radix.Root>
      <Radix.Trigger asChild>{children}</Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          side={side}
          sideOffset={offset}
          collisionPadding={offset}
          className={styles.content}
          data-testid="tooltip"
        >
          {content}
          {kbd && kbd.length > 0 && (
            <span className={styles.keys}>
              {kbd.map((key) => (
                <kbd key={key} className={styles.key}>
                  {key}
                </kbd>
              ))}
            </span>
          )}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
  // A tooltip outside any provider still works; it just has no neighbours to skip with.
  return shared ? tooltip : <TooltipProvider>{tooltip}</TooltipProvider>;
}
