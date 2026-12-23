import { describe, expect, it, vi } from "vitest";
import { type Command, createCommandsRegistry } from "../src/registries/commands";

const command = (id: string, extra: Partial<Command> = {}): Command => ({
  id,
  title: id,
  category: "Graph",
  run: () => {},
  ...extra,
});

describe("commands registry", () => {
  it("holds each command under its id, in the order registered", () => {
    const run = vi.fn();
    const commands = createCommandsRegistry([command("graph.fit")]);
    commands.register(command("graph.relayout", { icon: "refresh", when: "hasSelection", run }));

    expect(commands.list().map(({ id }) => id)).toEqual(["graph.fit", "graph.relayout"]);
    commands.get("graph.relayout")?.run();
    expect(run).toHaveBeenCalledOnce();
    expect(commands.get("nothing")).toBeUndefined();
  });

  it("refuses a second command with the same id, at the start too", () => {
    const commands = createCommandsRegistry([command("graph.fit")]);
    expect(() => commands.register(command("graph.fit"))).toThrow(/"graph.fit" is already/);
    expect(() => createCommandsRegistry([command("a"), command("a")])).toThrow(/already/);
  });

  it("removes a command, but never the one that took its id later", () => {
    const commands = createCommandsRegistry();
    const remove = commands.register(command("a"));
    remove();
    expect(commands.list()).toEqual([]);
    commands.register(command("a"));
    remove();
    expect(commands.list()).toHaveLength(1);
  });

  it("tells subscribers of each change, with a list that is new only then", () => {
    const commands = createCommandsRegistry();
    const heard = vi.fn();
    const stop = commands.subscribe(heard);
    const before = commands.list();
    expect(commands.list()).toBe(before);
    const remove = commands.register(command("a"));
    expect(commands.list()).not.toBe(before);
    remove();
    stop();
    commands.register(command("b"));
    expect(heard).toHaveBeenCalledTimes(2);
  });
});
