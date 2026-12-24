import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Callout } from "./Callout";

afterEach(cleanup);

describe("Callout", () => {
  it.each([
    ["info", "Note", "info"],
    ["warning", "Warning", "warning"],
    ["danger", "Danger", "error"],
    ["missing", "Missing receipt", "receipt"],
  ] as const)("says it is %s without its colour", (tone, name, icon) => {
    render(<Callout tone={tone}>Words</Callout>);

    expect(screen.getByRole("note")).toHaveAttribute("data-tone", tone);
    expect(screen.getByRole("img", { name })).toHaveAttribute("data-icon", icon);
  });

  it("shows a title over the words, and no empty one", () => {
    const { rerender } = render(
      <Callout tone="info" title="Read this first">
        Words
      </Callout>,
    );
    expect(screen.getByText("Read this first").tagName).toBe("P");

    rerender(<Callout tone="info">Words</Callout>);
    expect(screen.getByRole("note")).toHaveTextContent(/^Words$/);
  });

  it("holds paragraphs and lists, as Markdown brings them", () => {
    render(
      <Callout tone="warning">
        <p>One</p>
        <ul>
          <li>Two</li>
        </ul>
      </Callout>,
    );

    expect(screen.getByRole("listitem").closest("p")).toBeNull();
    expect(screen.getByRole("note")).toHaveTextContent("OneTwo");
  });

  it("takes a class from its parent", () => {
    render(
      <Callout tone="info" className="wide">
        Words
      </Callout>,
    );

    expect(screen.getByRole("note")).toHaveClass("wide");
  });
});
