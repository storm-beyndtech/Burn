import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PaneHeader } from "./PaneHeader";

afterEach(cleanup);

describe("PaneHeader", () => {
  it("names the pane with a heading", () => {
    render(<PaneHeader title="Inspector" />);

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Inspector");
    expect(screen.getByTestId("pane-header")).toHaveTextContent(/^Inspector$/);
  });

  it("takes a subtitle and a toolbar", () => {
    render(
      <PaneHeader
        title="TX-0001.json"
        subtitle="receipts"
        toolbar={<button type="button">Copy</button>}
      />,
    );

    expect(screen.getByText("receipts")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
    expect(screen.getByRole("heading")).toHaveTextContent(/^TX-0001.json$/);
  });
});
