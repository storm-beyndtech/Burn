import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Kbd } from "./Kbd";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const chips = () => [...screen.getByTestId("kbd").children].map((chip) => chip.textContent);

describe("Kbd", () => {
  it("names each key as this keyboard does", () => {
    render(<Kbd keys={["Mod", "Alt", "Shift", "ArrowLeft"]} />);

    expect(chips()).toEqual(["Ctrl", "Alt", "Shift", "←"]);
  });

  it("uses a Mac's own signs on a Mac", () => {
    vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
    render(<Kbd keys={["Mod", "Alt", "Shift", "K"]} />);

    expect(chips()).toEqual(["⌘", "⌥", "⇧", "K"]);
  });
});
