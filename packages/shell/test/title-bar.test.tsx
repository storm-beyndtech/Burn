import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TitleBar } from "../src/chrome/TitleBar";

// BW-07-10: which case this is, and the way to anything in it.

afterEach(cleanup);

it("says which case is open, and opens the palette", () => {
  const onFind = vi.fn();
  render(<TitleBar title="The desk" kbd={["Mod", "P"]} onFind={onFind} />);
  expect(screen.getByRole("banner")).toContainElement(screen.getByRole("heading", { level: 1 }));
  expect(screen.getByRole("heading")).toHaveTextContent("The desk");
  fireEvent.click(screen.getByRole("button", { name: /^Find a file or a command/ }));
  expect(onFind).toHaveBeenCalledOnce();
});

it("puts nothing in place of a title it doesn't have", () => {
  render(<TitleBar kbd={["Mod", "P"]} onFind={() => {}} />);
  expect(screen.queryByText(/untitled|loading|no case/i)).toBeNull();
});
