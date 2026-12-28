import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createViewStateStore } from "../../layout/view-state";
import { askedKey, Search, type SearchProps } from "./Search";

afterEach(cleanup);

const files: Record<string, string> = {
  "00_CASE.md": "# The desk\n\nHub H pays for all of it.\n",
  "data/rows.csv": `who,paid\n${"hub h,1\n".repeat(12)}`,
  "shot.png": "",
};
const source = {
  list: async () => Object.keys(files).map((path) => ({ kind: "file", path, size: 1 }) as const),
  watch: () => () => {},
  read: async (path: string) => new TextEncoder().encode(files[path]),
};
const show = (props: Partial<SearchProps> = {}) => {
  const onOpen = vi.fn();
  const store = createViewStateStore();
  render(<Search source={source} stateKey="search" onOpen={onOpen} store={store} {...props} />);
  return { onOpen, store };
};
const field = () => screen.getByRole("textbox", { name: "Search every file" });
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const status = () => screen.getByRole("status");

describe("Search", () => {
  it("finds a line, and opens the file at it", async () => {
    const { onOpen } = show();
    type("hub h");
    await waitFor(() => expect(status()).toHaveTextContent("13 lines in 2 files"));

    const [note] = await screen.findAllByRole("listitem");
    const line = within(note as HTMLElement)
      .getByText("Hub H")
      .closest("button") as HTMLElement;
    fireEvent.click(line);
    const item = { type: "file", id: "00_CASE.md", title: "00_CASE.md", line: 3 };
    expect(onOpen).toHaveBeenCalledWith(item, { pin: false });
    fireEvent.doubleClick(line);
    expect(onOpen).toHaveBeenLastCalledWith(item, { pin: true });
  });

  it("opens the first on Enter", async () => {
    const { onOpen } = show();
    type("hub h");
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(2));
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ line: 3 }), { pin: true });
  });

  it("shows a few lines of a file, and the rest when asked", async () => {
    show();
    type("hub h,1");
    const more = await screen.findByRole("button", { name: "7 more lines" });
    expect(screen.getAllByText("hub h,1")).toHaveLength(5);
    fireEvent.click(more);
    expect(screen.getAllByText("hub h,1")).toHaveLength(12);
  });

  it("says when there is nothing, and what it couldn't look into", async () => {
    show();
    type("nobody");
    await waitFor(() => expect(status()).toHaveTextContent("Nothing says “nobody”."));
    expect(screen.getByText("1 file not searched: no text to read.")).toHaveAttribute(
      "title",
      "shot.png",
    );
  });

  it("waits for two letters", async () => {
    show();
    type("h");
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(screen.queryByRole("list")).toBeNull();
    expect(status()).toBeEmptyDOMElement();
  });

  it("goes through what it found with the arrows, and back", async () => {
    show();
    type("hub h");
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(2));
    field().focus();
    fireEvent.keyDown(field(), { key: "ArrowDown" });
    expect(document.activeElement).toHaveTextContent("00_CASE.md");
    fireEvent.keyDown(document.activeElement as Element, { key: "ArrowDown" });
    expect(document.activeElement).toHaveTextContent("Hub H pays");
    fireEvent.keyDown(document.activeElement as Element, { key: "ArrowUp" });
    fireEvent.keyDown(document.activeElement as Element, { key: "ArrowUp" });
    expect(field()).toHaveFocus();
  });

  it("takes the focus when it is asked for, and not on its own", () => {
    const { store } = show();
    expect(field()).not.toHaveFocus();
    act(() => store.set(askedKey("search"), 1));
    expect(field()).toHaveFocus();
  });

  it("keeps what was typed for the next time it is shown", () => {
    const store = createViewStateStore();
    show({ store });
    type("hub h");
    cleanup();
    show({ store });
    expect(field()).toHaveValue("hub h");
  });

  it("says why it can't", async () => {
    show({ error: "the folder is gone" });
    expect(screen.getByText("the folder is gone")).toBeInTheDocument();
    cleanup();
    show({ source: { ...source, list: () => Promise.reject(new Error("not allowed")) } });
    expect(await screen.findByText("not allowed")).toBeInTheDocument();
  });
});
