import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FileIcon } from "./FileIcon";

afterEach(cleanup);

const glyph = () => screen.getByTestId("icon");

describe("FileIcon", () => {
  it("draws a file by its kind, and says nothing", () => {
    render(<FileIcon path="data/transfers.csv" kind="file" />);

    expect(glyph()).toHaveAttribute("data-icon", "table");
    expect(glyph()).toHaveAttribute("aria-hidden", "true");
  });

  it("draws a folder shut or open, whatever its name ends in", () => {
    const { rerender } = render(<FileIcon path="old.csv" kind="folder" />);
    expect(glyph()).toHaveAttribute("data-icon", "folder");

    rerender(<FileIcon path="old.csv" kind="folder" open />);
    expect(glyph()).toHaveAttribute("data-icon", "folder-open");
  });

  it("is small unless asked", () => {
    const { rerender } = render(<FileIcon path="a.md" kind="file" />);
    expect(glyph().querySelector("svg")).toHaveAttribute("width", "14");

    rerender(<FileIcon path="a.md" kind="file" size="md" />);
    expect(glyph().querySelector("svg")).toHaveAttribute("width", "16");
  });
});
