import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PropertiesSection, type Property } from "./PropertiesSection";

afterEach(cleanup);

const rows: Property[] = [
  { label: "Address", value: "GeUn…a1F3", copyValue: "GeUnfVQF" },
  { label: "Label", value: null },
];
const header = () => screen.getByRole("button", { name: "WAL-001" });

describe("PropertiesSection", () => {
  it("lists each property under what is selected, and keeps a gap as one", () => {
    render(<PropertiesSection title="WAL-001" rows={rows} />);

    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(/^WAL-001$/);
    expect(screen.getAllByRole("term").map((term) => term.textContent)).toEqual([
      "Address",
      "Label",
    ]);
    expect(screen.getAllByRole("definition")[1]).toHaveTextContent("none");
  });

  it("copies the whole value, not what is shown", () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    render(<PropertiesSection title="WAL-001" rows={rows} />);
    const [copy, ...more] = screen.getAllByRole("button").slice(1);
    fireEvent.click(copy as HTMLElement);

    expect(more).toEqual([]);
    expect(writeText).toHaveBeenCalledExactlyOnceWith("GeUnfVQF");
    vi.unstubAllGlobals();
  });

  it("draws nothing when there are none, and holds the place while loading", () => {
    const { container, rerender } = render(<PropertiesSection title="WAL-001" rows={[]} />);
    expect(container).toBeEmptyDOMElement();

    rerender(<PropertiesSection title="WAL-001" rows={rows} loading />);
    expect(screen.getByTestId("loading-state")).toBeInTheDocument();
    expect(screen.queryByRole("term")).toBeNull();
  });

  it("stands without a heading when it has no title", () => {
    render(<PropertiesSection rows={rows} />);

    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getAllByRole("term")).toHaveLength(2);
  });

  it("collapses", () => {
    render(<PropertiesSection title="WAL-001" rows={rows} />);
    fireEvent.click(header());

    expect(header()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("term")).toBeNull();
  });
});
