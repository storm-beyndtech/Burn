import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CommandItem } from "./CommandItem";

afterEach(cleanup);

const row = () => screen.getByTestId("command-item");

describe("CommandItem", () => {
  it("shows the title, its kind and its keys", () => {
    render(<CommandItem title="Show map" icon="map" category="View" kbd={["Alt", "2"]} />);

    expect(row()).toHaveTextContent("Show mapViewAlt2");
    expect(screen.getByTestId("icon")).toHaveAttribute("data-icon", "map");
  });

  it("marks the letters that were typed", () => {
    render(<CommandItem title="Show map" marks={[0, 1, 5]} />);

    expect([...row().querySelectorAll("b")].map((run) => run.textContent)).toEqual(["Sh", "m"]);
    expect(row()).toHaveTextContent("Show map");
  });

  it("gives a file the glyph of its kind", () => {
    render(<CommandItem title="WAL-001.md" path="wallets/WAL-001.md" category="wallets" />);

    expect(screen.getByTestId("file-icon")).toHaveAttribute("data-glyph", "markdown");
  });

  it("passes on what the list around it says", () => {
    render(<CommandItem title="Undo" role="option" aria-selected="true" aria-disabled="true" />);

    expect(screen.getByRole("option")).toHaveAttribute("aria-selected", "true");
    expect(row()).toHaveAttribute("aria-disabled", "true");
  });
});
