import type { KeyboardEvent, ReactNode } from "react";
import { Children, Fragment, useLayoutEffect, useRef } from "react";
import { Separator } from "../../atoms/Separator";
import styles from "./Toolbar.module.css";

export type ToolbarProps = {
  /** What the toolbar is for: its accessible name. */
  label: string;
  /** ToolbarGroups of IconButtons. */
  children: ReactNode;
  className?: string;
};

export type ToolbarGroupProps = {
  children: ReactNode;
  className?: string;
};

const items = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>("button"));

const NEXT: Record<string, (index: number, count: number) => number> = {
  ArrowRight: (index, count) => (index + 1) % count,
  ArrowLeft: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (_, count) => count - 1,
};

/**
 * A row of IconButtons in groups, after the replay's floating map toolbar (`.ws-layers`). One Tab
 * stop: the arrow keys move between buttons (wrapping), Home and End go to the ends.
 */
export function Toolbar({ label, children, className }: ToolbarProps) {
  const root = useRef<HTMLDivElement>(null);
  const current = useRef(0);

  // Roving tab stop: only the current button is in the tab order. Rerun on every render, since
  // the buttons inside can change.
  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    const buttons = items(element);
    current.current = Math.min(current.current, Math.max(buttons.length - 1, 0));
    buttons.forEach((button, index) => {
      button.tabIndex = index === current.current ? 0 : -1;
    });
  });

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = NEXT[event.key];
    const element = root.current;
    if (!step || !element) return;
    const buttons = items(element);
    if (buttons.length === 0) return;
    event.preventDefault();
    const next = buttons[step(current.current, buttons.length)];
    next?.focus();
  };

  // Focus by pointer or by key: the focused button becomes the tab stop.
  const track = () => {
    const element = root.current;
    if (!element) return;
    const buttons = items(element);
    const index = buttons.indexOf(document.activeElement as HTMLElement);
    if (index < 0) return;
    current.current = index;
    buttons.forEach((button, at) => {
      button.tabIndex = at === index ? 0 : -1;
    });
  };

  return (
    <div
      ref={root}
      role="toolbar"
      aria-label={label}
      aria-orientation="horizontal"
      data-testid="toolbar"
      className={[styles.root, className].filter(Boolean).join(" ")}
      onKeyDown={move}
      onFocus={track}
    >
      {Children.toArray(children).map((group, index) => (
        <Fragment key={(group as { key?: string }).key ?? index}>
          {index > 0 && <Separator orientation="vertical" inset={1} />}
          {group}
        </Fragment>
      ))}
    </div>
  );
}

/** A run of related buttons; the toolbar puts a hairline between groups. */
export function ToolbarGroup({ children, className }: ToolbarGroupProps) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group inside a toolbar, not a form fieldset
    <div
      role="group"
      data-testid="toolbar-group"
      className={[styles.group, className].filter(Boolean).join(" ")}
    >
      {children}
    </div>
  );
}
