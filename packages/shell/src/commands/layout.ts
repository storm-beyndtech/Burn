import type { Layout } from "../layout/layout";
import type { Command } from "../registries/commands";
import type { ViewEntry } from "../registries/views";

/** The layout commands without keys, and why. */
export const LAYOUT_WITHOUT_KEYS: Readonly<Record<string, string>> = {
  "layout.stretch": "Dragging the timeline's edge or its own button is nearer.",
  "layout.reset": "It moves everything at once: too much for a key pressed by mistake.",
};

/**
 * BW-07-18: every layout action as a command. The right side's view has only its toggle, which the
 * frame gives: it comes and goes with what is selected.
 */
export function layoutCommands(layout: Layout, views: readonly ViewEntry[]): readonly Command[] {
  const inGroups = [
    ["splitRight", "Split right", () => layout.split(undefined, "right")],
    ["splitDown", "Split down", () => layout.split(undefined, "down")],
    ["moveLeft", "Move tab left", () => layout.move("left")],
    ["moveRight", "Move tab right", () => layout.move("right")],
    ["moveUp", "Move tab up", () => layout.move("up")],
    ["moveDown", "Move tab down", () => layout.move("down")],
    ["maximise", "Full screen", () => layout.toggleFull()],
    ["float", "Float, or put back", () => layout.toggleFloat()],
    ["popout", "Open in a window", () => layout.popOut()],
  ] as const;
  const whole = [
    ["undo", "Undo layout change", layout.undo, "canUndo"],
    ["redo", "Redo layout change", layout.redo, "canRedo"],
    ["reset", "Reset layout", layout.reset, "!mobile"],
  ] as const;
  return [
    ...views
      .filter(({ defaultPlacement }) => defaultPlacement !== "right")
      .flatMap(({ id, title, icon }) => [
        {
          id: `view.show.${id}`,
          title: `Show ${title}`,
          category: "View",
          icon,
          inPalette: `view.${id} != shown`,
          run: () => layout.show(id),
        },
        {
          id: `view.hide.${id}`,
          title: `Hide ${title}`,
          category: "View",
          icon,
          when: `view.${id} == shown`,
          run: () => layout.hide(id),
        },
        {
          id: `view.toggle.${id}`,
          title: `Show or hide ${title}`,
          category: "View",
          icon,
          inPalette: false as const,
          run: () => layout.toggle(id),
        },
      ]),
    { id: "view.close", title: "Close tab", category: "View", run: () => layout.close() },
    ...inGroups.map(([id, title, run]) => ({
      id: `group.${id}`,
      title,
      category: "Layout",
      when: "!mobile",
      run,
    })),
    {
      id: "layout.stretch",
      title: "Expand or shrink the timeline",
      category: "Layout",
      icon: "timeline" as const,
      when: "!mobile && view.timeline != hidden",
      run: () => layout.stretch(),
    },
    ...whole.map(([id, title, run, when]) => ({
      id: `layout.${id}`,
      title,
      category: "Layout",
      when,
      run,
    })),
  ];
}
