import type { IconName } from "@burn/icons";

/** One action, as 02-architecture's registry table gives it. */
export interface Command {
  /** Dotted and stable: keybindings and saved menus name it, e.g. `graph.relayout`. */
  id: string;
  /** What it does, in the words the palette and menus show. */
  title: string;
  /** The heading it stands under in the palette, e.g. "Graph". */
  category: string;
  icon?: IconName;
  /** When it applies: a clause over the context keys (`holds`). Without one, always. */
  when?: string;
  /**
   * When the palette lists it, if that is less often than it applies: a clause, or false for one
   * only keys ask for. Alt+2 goes to a map already on screen; "Show map" would be noise then.
   */
  inPalette?: false | string;
  run: () => void | Promise<void>;
}

/** Every action in the app. The palette, menus, toolbars and keybindings all read this one list. */
export interface CommandsRegistry {
  /** Adds a command and returns the call that removes it. A second one with the same id throws. */
  register(command: Command): () => void;
  get(id: string): Command | undefined;
  /** Every registered command, in the order it was registered. */
  list(): readonly Command[];
  /** Calls `listener` after each register or removal; returns the unsubscribe. */
  subscribe(listener: () => void): () => void;
}

export function createCommandsRegistry(entries: readonly Command[] = []): CommandsRegistry {
  const commands = new Map<string, Command>();
  const listeners = new Set<() => void>();
  let listed: readonly Command[] = [];
  const changed = () => {
    listed = [...commands.values()];
    for (const listener of [...listeners]) listener();
  };
  const registry: CommandsRegistry = {
    register(command) {
      if (commands.has(command.id))
        throw new Error(`a command with id "${command.id}" is already registered`);
      commands.set(command.id, command);
      changed();
      return () => {
        if (commands.get(command.id) !== command) return;
        commands.delete(command.id);
        changed();
      };
    },
    get: (id) => commands.get(id),
    list: () => listed,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  for (const command of entries) registry.register(command);
  return registry;
}
