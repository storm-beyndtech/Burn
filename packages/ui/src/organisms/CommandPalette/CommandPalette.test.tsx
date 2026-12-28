import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { CommandPalette, type CommandPaletteProps } from "./CommandPalette";

// jsdom has no layout: the list asks for its size and to bring a row into view.
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView ??= () => {};
});
afterEach(cleanup);

const groups = [
  { heading: "Recent", items: [{ id: "undo", title: "Undo layout change" }] },
  {
    heading: "All",
    items: [
      { id: "map", title: "Show map", kbd: ["Alt", "2"] },
      { id: "graph", title: "Show graph" },
    ],
  },
];
const show = (props: Partial<CommandPaletteProps> = {}) => {
  const spies = { onOpenChange: vi.fn(), onQueryChange: vi.fn(), onPick: vi.fn() };
  const all = { open: true, label: "Commands", placeholder: "Do something", query: "", groups };
  const view = render(<CommandPalette {...all} {...spies} {...props} />);
  return { ...spies, ...view, all };
};
function Page({ onPick }: Pick<CommandPaletteProps, "onPick">) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Find
      </button>
      <CommandPalette
        open={open}
        onOpenChange={setOpen}
        label="Commands"
        placeholder="Do something"
        query=""
        onQueryChange={() => {}}
        groups={groups}
        onPick={onPick}
      />
    </>
  );
}
const field = () => screen.getByRole("combobox");
const chosen = () => screen.getByRole("option", { selected: true });

describe("CommandPalette", () => {
  it("isn't there until it is opened", () => {
    show({ open: false });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens with the focus in its field, and its items under their headings", () => {
    show();
    expect(screen.getByRole("dialog", { name: "Commands" })).toBeInTheDocument();
    expect(field()).toHaveFocus();
    expect(screen.getAllByRole("option")).toHaveLength(3);
    expect(within(screen.getByRole("group", { name: "Recent" })).getByRole("option")).toBe(
      chosen(),
    );
  });

  it("picks with the arrows and Enter, or a click, once it has gone", async () => {
    const onPick = vi.fn(() => expect(screen.queryByRole("dialog")).toBeNull());
    render(<Page onPick={onPick} />);
    const button = screen.getByRole("button", { name: "Find" });
    button.focus();
    fireEvent.click(button);
    fireEvent.keyDown(field(), { key: "ArrowDown" });
    fireEvent.keyDown(field(), { key: "Enter" });
    await vi.waitFor(() => expect(onPick).toHaveBeenLastCalledWith("map"));
    expect(button).toHaveFocus();

    fireEvent.click(button);
    fireEvent.click(screen.getByRole("option", { name: "Show graph" }));
    await vi.waitFor(() => expect(onPick).toHaveBeenLastCalledWith("graph"));
    expect(onPick).toHaveBeenCalledTimes(2);
  });

  it("goes back to the first item when what was found changes", () => {
    const { all, rerender, onPick, onOpenChange, onQueryChange } = show();
    fireEvent.keyDown(field(), { key: "ArrowDown" });
    fireEvent.keyDown(field(), { key: "ArrowDown" });
    expect(chosen()).toHaveTextContent("Show graph");

    const found = [{ items: [{ id: "map", title: "Show map" }] }];
    const rest = { onPick, onOpenChange, onQueryChange };
    rerender(<CommandPalette {...all} {...rest} query="ma" groups={found} />);
    expect(chosen()).toHaveTextContent("Show map");
  });

  it("reports what is typed, and leaves the finding to whoever opened it", () => {
    const { onQueryChange } = show();
    fireEvent.change(field(), { target: { value: "zzz" } });
    expect(onQueryChange).toHaveBeenCalledWith("zzz");
    expect(screen.getAllByRole("option")).toHaveLength(3);
  });

  it("says why there is nothing to pick", () => {
    show({ groups: [], note: "No command is called that." });
    expect(screen.getByRole("status")).toHaveTextContent("No command is called that.");
  });

  it("closes on Escape, and gives the focus back", async () => {
    const onPick = vi.fn();
    render(<Page onPick={onPick} />);
    const button = screen.getByRole("button", { name: "Find" });
    button.focus();
    fireEvent.click(button);
    fireEvent.keyDown(field(), { key: "Escape" });
    await vi.waitFor(() => expect(button).toHaveFocus());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onPick).not.toHaveBeenCalled();
  });
});
