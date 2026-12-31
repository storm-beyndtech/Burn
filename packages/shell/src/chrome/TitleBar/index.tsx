import { Icon, IconButton, Kbd, Surface, Text } from "@burn/ui";
import styles from "./TitleBar.module.css";

export type TitleBarProps = {
  /** What the case calls itself. Nothing stands in for it while it isn't known. */
  title?: string;
  /** The keys that open the same. */
  kbd: readonly string[];
  onFind: () => void;
  /** Opens another case, where that can be done. */
  open?: { kbd: readonly string[]; onOpen: () => void };
  /** Reads a wallet off the chain, where that can be done. */
  read?: { kbd: readonly string[]; onRead: () => void };
  /** The window's own buttons, where the window has no bar of its own over this one. */
  controls?: WindowControls;
};

/** What a desktop window hands the TitleBar, so that one row does for both (BW-08-03). */
export interface WindowControls {
  maximised: boolean;
  onMinimise: () => void;
  /** Makes it fill the screen, or puts it back. */
  onMaximise: () => void;
  onClose: () => void;
  /** What marks the bar as the place to drag the window by, as its host reads it. */
  drag: Readonly<Record<`data-${string}`, string>>;
}

/**
 * The row over everything (BW-07-10), after the replay's `.ws-title`: which case this is, and the
 * way to anything in it. What is open says so on its own tab, so it isn't said again here.
 */
export function TitleBar({ title, kbd, onFind, open, read, controls }: TitleBarProps) {
  return (
    <Surface
      level={0}
      as="header"
      className={styles.root}
      data-testid="titlebar"
      {...(controls && { "data-window": "", ...controls.drag })}
    >
      <div className={styles.case}>
        {title !== undefined && (
          <Text as="h1" size="lg" weight="semibold" truncate className={styles.title} title={title}>
            {title}
          </Text>
        )}
        {open && (
          <IconButton
            icon="folder-open"
            label="Open a case folder"
            kbd={[...open.kbd]}
            onClick={open.onOpen}
          />
        )}
        {read && (
          <IconButton
            icon="wallet"
            label="Read a wallet"
            kbd={[...read.kbd]}
            onClick={read.onRead}
          />
        )}
      </div>
      <button type="button" className={styles.find} aria-haspopup="dialog" onClick={onFind}>
        <Icon name="search" size="sm" />
        <span className={styles.words}>Find a file or a command</span>
        <span className={styles.keys}>
          <Kbd keys={kbd} />
        </span>
      </button>
      {controls && (
        <div className={styles.controls}>
          <button type="button" aria-label="Minimise" onClick={controls.onMinimise}>
            <Icon name="window-minimise" size="sm" />
          </button>
          <button
            type="button"
            aria-label={controls.maximised ? "Restore" : "Maximise"}
            onClick={controls.onMaximise}
          >
            <Icon name={controls.maximised ? "window-restore" : "window-maximise"} size="sm" />
          </button>
          <button
            type="button"
            aria-label="Close Burn"
            className={styles.close}
            onClick={controls.onClose}
          >
            <Icon name="close" size="sm" />
          </button>
        </div>
      )}
    </Surface>
  );
}
