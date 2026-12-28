import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SearchField } from "./SearchField";

afterEach(cleanup);

const field = () => screen.getByRole("textbox", { name: "Search the case" });
const show = (props: Partial<Parameters<typeof SearchField>[0]> = {}) => {
  const onChange = vi.fn();
  render(<SearchField label="Search the case" value="" onChange={onChange} {...props} />);
  return onChange;
};

describe("SearchField", () => {
  it("is named, and reports what is typed", () => {
    const onChange = show();
    fireEvent.change(field(), { target: { value: "hub" } });

    expect(onChange).toHaveBeenCalledWith("hub");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("is emptied by its button, and keeps the focus", () => {
    const onChange = show({ value: "hub" });
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));

    expect(onChange).toHaveBeenCalledWith("");
    expect(field()).toHaveFocus();
  });

  it("is emptied by Escape, which goes on to what is around it once there is nothing left", () => {
    const outer = vi.fn();
    const onChange = show({ value: "hub", onKeyDown: outer });
    fireEvent.keyDown(field(), { key: "Escape" });
    expect(onChange).toHaveBeenCalledWith("");
    expect(outer).not.toHaveBeenCalled();
    cleanup();

    show({ onKeyDown: outer });
    fireEvent.keyDown(field(), { key: "Escape" });
    expect(outer).toHaveBeenCalledOnce();
  });

  it("shows the keys only while it is empty", () => {
    show({ kbd: ["Mod", "Shift", "F"] });
    expect(screen.getByTestId("kbd")).toHaveTextContent("CtrlShiftF");
    cleanup();

    show({ kbd: ["Mod", "Shift", "F"], value: "hub" });
    expect(screen.queryByTestId("kbd")).toBeNull();
  });

  it("says when what was typed can't be searched for", () => {
    show({ invalid: true });
    expect(field()).toHaveAttribute("aria-invalid", "true");
  });

  it("hands over the field, to be given the focus", () => {
    const ref = createRef<HTMLInputElement>();
    show({ ref });
    ref.current?.focus();
    expect(field()).toHaveFocus();
  });
});
