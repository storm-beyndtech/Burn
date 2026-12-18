import { useTheme } from "@burn/themes";
import { StatusBarItem, Surface } from "@burn/ui";
import { useRef, useState } from "react";
import { ThemePicker } from "../../theme-picker";
import styles from "./StatusBar.module.css";

/**
 * The fixed bottom row in the voice of the replay's `.ws-status` mono line (BW-02-14). At its end,
 * the theme in use; pressing it opens the theme picker (BW-03-07), the one theme control.
 */
export function StatusBar() {
  const { theme } = useTheme();
  const [open, setOpen] = useState(false);
  const control = useRef<HTMLDivElement>(null);

  const close = (restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) control.current?.querySelector<HTMLElement>("button")?.focus();
  };

  return (
    <Surface level={0} as="footer" className={styles.root} data-testid="statusbar">
      <div ref={control} className={styles.theme} data-theme-control>
        <StatusBarItem
          icon="theme"
          tooltip="Change theme"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          onKeyDown={(event) => {
            if (event.key === "ArrowUp" || event.key === "ArrowDown") {
              event.preventDefault();
              setOpen(true);
            }
          }}
        >
          {theme.name}
        </StatusBarItem>
        {open && <ThemePicker onClose={close} />}
      </div>
    </Surface>
  );
}
