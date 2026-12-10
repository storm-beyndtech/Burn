// BW-03-07: the small theme picker, after the replay's (burn-replay-study review.js,
// installThemePicker): a raised list anchored to its trigger, focus on the theme in use, arrows
// to move, Escape to close and return focus, a press outside to dismiss. Moving previews the
// theme on the whole workstation; Enter or a click keeps it, Escape or leaving puts back the one
// in use. The picker is a Popover-sized overlay (08-guardrails) until the Popover lands (M7).
import { applyTheme, type Theme, useTheme } from "@burn/themes";
import type { ColorToken } from "@burn/tokens";
import { Surface, ThemeOption } from "@burn/ui";
import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { themeScopeCss } from "./scope";
import styles from "./ThemePicker.module.css";

// The samples each row shows: the ground, the panes, the words, the accent and the ember.
const swatches: ColorToken[] = ["surface0", "surface1", "text", "accent", "ember"];

/** Render it inside the element marked `data-theme-control` that also holds its trigger. */
export interface ThemePickerProps {
  /** Called once the picker is done. `restoreFocus` is false when a press outside closed it. */
  onClose(restoreFocus: boolean): void;
}

/** The option rows in a list, in order. */
const rowsIn = (list: HTMLElement | null) => [
  ...(list?.querySelectorAll<HTMLElement>('[role="option"]') ?? []),
];

/** Shows a theme without choosing it, the way the provider applies one (07-themes). */
function show(theme: Theme) {
  applyTheme(theme, document.documentElement);
  window.dispatchEvent(
    new CustomEvent("themechange", { detail: { id: theme.id, polarity: theme.polarity } }),
  );
}

export function ThemePicker({ onClose }: ThemePickerProps) {
  const { theme, themes, setTheme } = useTheme();
  const list = useRef<HTMLDivElement>(null);
  const previewed = useRef<Theme | null>(null);
  const scopes = useMemo(() => themeScopeCss(themes), [themes]);

  const rows = () => rowsIn(list.current);

  const revert = useCallback(() => {
    if (previewed.current && previewed.current.id !== theme.id) show(theme);
    previewed.current = null;
  }, [theme]);

  const commit = (id: string) => {
    previewed.current = null;
    setTheme(id);
    onClose(true);
  };

  const cancel = (restoreFocus: boolean) => {
    revert();
    onClose(restoreFocus);
  };

  // Open on the theme in use, as the replay does.
  useLayoutEffect(() => {
    const index = themes.findIndex((item) => item.id === theme.id);
    rowsIn(list.current)[Math.max(index, 0)]?.focus();
  }, [theme.id, themes]);

  // A press anywhere else dismisses it without keeping a preview.
  const cancelRef = useRef(cancel);
  cancelRef.current = cancel;
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const control = list.current?.closest("[data-theme-control]") ?? list.current;
      if (control && !control.contains(event.target as Node)) cancelRef.current(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  // Closed some other way (the trigger pressed again): nothing previewed may stay on screen.
  useEffect(() => revert, [revert]);

  const move = (index: number) => {
    const target = themes[index];
    rows()[index]?.focus();
    if (target) {
      previewed.current = target;
      show(target);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = rows().indexOf(document.activeElement as HTMLElement);
    const last = themes.length - 1;
    const destinations: Record<string, number> = {
      ArrowDown: current >= last ? 0 : current + 1,
      ArrowUp: current <= 0 ? last : current - 1,
      Home: 0,
      End: last,
    };
    event.stopPropagation();
    if (event.key in destinations) {
      event.preventDefault();
      move(destinations[event.key] ?? 0);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const chosen = themes[current];
      if (chosen) commit(chosen.id);
    } else if (event.key === "Escape") {
      event.preventDefault();
      cancel(true);
    } else if (event.key === "Tab") {
      event.preventDefault();
      cancel(true);
    }
  };

  return (
    <Surface level={3} bordered data-testid="theme-picker" className={styles.root}>
      <style>{scopes}</style>
      <div
        ref={list}
        role="listbox"
        aria-label="Theme"
        className={styles.list}
        onKeyDown={onKeyDown}
      >
        {themes.map((item) => (
          <ThemeOption
            key={item.id}
            themeId={item.id}
            name={item.name}
            polarity={item.polarity}
            swatches={swatches}
            selected={item.id === theme.id}
            tabIndex={-1}
            onClick={() => commit(item.id)}
          />
        ))}
      </div>
    </Surface>
  );
}
