import "@testing-library/jest-dom/vitest";
import { TooltipProvider } from "@burn/ui";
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

it("offers another case only where one can be opened", () => {
  const onOpen = vi.fn();
  const name = "Open a case folder";
  const { rerender } = render(<TitleBar kbd={["Mod", "P"]} onFind={() => {}} />);
  expect(screen.queryByRole("button", { name })).toBeNull();
  rerender(
    <TooltipProvider>
      <TitleBar kbd={["Mod", "P"]} onFind={() => {}} open={{ kbd: ["Mod", "O"], onOpen }} />
    </TooltipProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name }));
  expect(onOpen).toHaveBeenCalledOnce();
});

it("has the window's buttons only in a window that hands them over", () => {
  const [onMinimise, onMaximise, onClose] = [vi.fn(), vi.fn(), vi.fn()];
  const bar = (maximised: boolean) => (
    <TitleBar
      kbd={["Mod", "P"]}
      onFind={() => {}}
      controls={{ maximised, onMinimise, onMaximise, onClose, drag: { "data-drag": "deep" } }}
    />
  );
  const { rerender } = render(<TitleBar kbd={["Mod", "P"]} onFind={() => {}} />);
  expect(screen.getAllByRole("button")).toHaveLength(1);
  expect(screen.getByRole("banner")).not.toHaveAttribute("data-window");
  rerender(bar(false));
  expect(screen.getByRole("banner")).toHaveAttribute("data-drag", "deep");
  for (const name of ["Minimise", "Maximise", "Close Burn"])
    fireEvent.click(screen.getByRole("button", { name }));
  for (const done of [onMinimise, onMaximise, onClose]) expect(done).toHaveBeenCalledOnce();
  rerender(bar(true));
  fireEvent.click(screen.getByRole("button", { name: "Restore" }));
  expect(onMaximise).toHaveBeenCalledTimes(2);
});

it("puts nothing in place of a title it doesn't have", () => {
  render(<TitleBar kbd={["Mod", "P"]} onFind={() => {}} />);
  expect(screen.queryByRole("heading")).toBeNull();
});
