import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FileIcon } from "./FileIcon";

afterEach(cleanup);

const icon = () => screen.getByTestId("file-icon");

describe("FileIcon", () => {
  it("draws a file by its kind, in the colour of that kind, and says nothing", () => {
    render(<FileIcon path="data/transfers.csv" kind="file" />);

    expect(icon()).toHaveAttribute("data-glyph", "table");
    expect(icon()).toHaveAttribute("data-hue", "green");
    expect(icon()).toHaveAttribute("aria-hidden", "true");
    expect(icon().querySelector("svg")).toHaveAttribute("fill", "currentColor");
  });

  it("draws a receipt with Burn's own glyph", () => {
    render(<FileIcon path={`receipts/${"0a".repeat(32)}.json`} kind="file" />);

    expect(icon()).toHaveAttribute("data-glyph", "receipt");
    expect(icon().querySelector("svg")).toBeInTheDocument();
  });

  it("draws a folder shut or open, whatever its name ends in", () => {
    const glyph = () => screen.getByTestId("icon");
    const { rerender } = render(<FileIcon path="old.csv" kind="folder" />);
    expect(glyph()).toHaveAttribute("data-icon", "folder");

    rerender(<FileIcon path="old.csv" kind="folder" open />);
    expect(glyph()).toHaveAttribute("data-icon", "folder-open");
  });

  it("is 16px unless asked", () => {
    const { rerender } = render(<FileIcon path="a.md" kind="file" />);
    expect(icon().querySelector("svg")).toHaveAttribute("width", "16");

    rerender(<FileIcon path="a.md" kind="file" size="sm" />);
    expect(icon().querySelector("svg")).toHaveAttribute("width", "14");
  });
});
