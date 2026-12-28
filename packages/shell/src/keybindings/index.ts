// BW-07-05: keys to commands, from one list. `Mod` is Ctrl, or Cmd on a Mac. Keys are matched by
// their place on the keyboard, so Alt doesn't change what a letter is.
import { type ContextKeys, holds } from "../context-keys";
import type { CommandsRegistry } from "../registries/commands";
import defaults from "./defaults.json";

export interface Keybinding {
  key: string;
  command: string;
}

export const defaultKeybindings: readonly Keybinding[] = defaults;

type Pressed = Pick<KeyboardEvent, "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">;

const names: Record<string, string> = { Backslash: "\\" };
const nameOf = (code: string) => names[code] ?? code.replace(/^(Key|Digit)/, "");

/** A key press written as the list writes it. */
export function keysOf(event: Pressed): string {
  return [
    (event.ctrlKey || event.metaKey) && "Mod",
    event.altKey && "Alt",
    event.shiftKey && "Shift",
    nameOf(event.code),
  ]
    .filter(Boolean)
    .join("+");
}

/** The keys more than one command asks for. */
export function conflicts(bindings: readonly Keybinding[]): string[] {
  const seen = new Set<string>();
  return bindings.flatMap(({ key }) => (seen.has(key) ? [key] : (seen.add(key), [])));
}

const typing = (event: KeyboardEvent) =>
  event.target instanceof Element && event.target.closest("input, textarea, [contenteditable]");

/** Runs the command a key press asks for. Returns the call that stops listening. */
export function bindKeys(
  commands: CommandsRegistry,
  bindings: readonly Keybinding[] = defaultKeybindings,
  target: Window = window,
  context: ContextKeys = () => undefined,
): () => void {
  const byKeys = new Map(bindings.map(({ key, command }) => [key, command]));
  const onKeyDown = (event: KeyboardEvent) => {
    // AltGr is Ctrl+Alt to the browser, and types characters.
    if (event.altKey && (event.getModifierState("AltGraph") || typing(event))) return;
    const command = commands.get(byKeys.get(keysOf(event)) ?? "");
    // One that doesn't apply leaves the keys to whoever else has a use for them.
    if (!command || !holds(command.when, context)) return;
    event.preventDefault();
    void command.run();
  };
  target.addEventListener("keydown", onKeyDown);
  return () => target.removeEventListener("keydown", onKeyDown);
}
