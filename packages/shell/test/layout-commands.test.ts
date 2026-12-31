// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { LAYOUT_WITHOUT_KEYS, layoutCommands } from "../src/commands/layout";
import { bindKeys, conflicts, defaultKeybindings, keysOf } from "../src/keybindings";
import type { Layout } from "../src/layout/layout";
import { createCommandsRegistry } from "../src/registries/commands";
import type { ViewEntry } from "../src/registries/views";

const view = (id: string, defaultPlacement: ViewEntry["defaultPlacement"] = "centre") =>
  ({ id, title: id, icon: "info", defaultPlacement }) as ViewEntry;
const names = ["explorer", "map", "graph", "proof", "campaign", "waterfall", "timeline"];
const views = [...names.map((id) => view(id)), view("inspector", "right")];
const spies = () =>
  new Proxy({} as Record<string, ReturnType<typeof vi.fn>>, {
    get(target, key: string) {
      target[key] ??= vi.fn();
      return target[key];
    },
  });
const commandsOf = (layout = spies()) => layoutCommands(layout as unknown as Layout, views);

let stop = () => {};
afterEach(() => stop());

describe("the layout's commands", () => {
  it("each have keys, or a reason not to", () => {
    const bound = new Set(defaultKeybindings.map(({ command }) => command));
    const without = commandsOf()
      .map(({ id }) => id)
      // A view's show has the keys: the same view needs no second and third.
      .filter((id) => !/^view\.(hide|toggle)\./.test(id) && !bound.has(id));
    expect(without).toEqual(Object.keys(LAYOUT_WITHOUT_KEYS));
  });

  it("are all there for the keys that ask for them", () => {
    // What the Frame adds beside the layout's own.
    const frames = [
      "view.toggle.inspector",
      "palette.commands",
      "palette.files",
      "search.case",
      "case.open",
      "case.read",
    ];
    const ids = new Set([...commandsOf().map(({ id }) => id), ...frames]);
    expect(defaultKeybindings.filter(({ command }) => !ids.has(command))).toEqual([]);
  });

  it("do what they say", () => {
    const layout = spies();
    const run = (id: string) =>
      commandsOf(layout)
        .find((command) => command.id === id)
        ?.run();
    run("view.show.graph");
    run("group.splitDown");
    run("group.moveUp");
    run("layout.reset");
    expect(layout.show).toHaveBeenCalledWith("graph");
    expect(layout.split).toHaveBeenCalledWith(undefined, "down");
    expect(layout.move).toHaveBeenCalledWith("up");
    expect(layout.reset).toHaveBeenCalled();
  });
});

describe("the keys", () => {
  it("never ask for two things", () => {
    expect(conflicts(defaultKeybindings)).toEqual([]);
    expect(conflicts([...defaultKeybindings, { key: "Mod+B", command: "other" }])).toEqual([
      "Mod+B",
    ]);
  });

  it("are read by their place, with Cmd for Ctrl", () => {
    const press = (code: string, more: object = {}) =>
      keysOf({ code, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...more });
    expect(press("KeyB", { ctrlKey: true })).toBe("Mod+B");
    expect(press("KeyZ", { metaKey: true, altKey: true, shiftKey: true })).toBe("Mod+Alt+Shift+Z");
    expect(press("Digit3", { altKey: true })).toBe("Alt+3");
    expect(press("Backslash", { ctrlKey: true })).toBe("Mod+\\");
  });

  it("run their command, but not over someone typing", () => {
    const run = vi.fn();
    const commands = createCommandsRegistry([{ id: "a", title: "a", category: "", run }]);
    stop = bindKeys(commands, [{ key: "Alt+3", command: "a" }]);
    const press = (target: EventTarget, init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent("keydown", {
        code: "Digit3",
        altKey: true,
        bubbles: true,
        cancelable: true,
        ...init,
      });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(press(document.body)).toBe(true);
    expect(run).toHaveBeenCalledOnce();
    const input = document.body.appendChild(document.createElement("input"));
    expect(press(input)).toBe(false);
    expect(press(document.body, { modifierAltGraph: true })).toBe(false);
    expect(press(document.body, { shiftKey: true })).toBe(false);
    expect(run).toHaveBeenCalledOnce();
  });
});
