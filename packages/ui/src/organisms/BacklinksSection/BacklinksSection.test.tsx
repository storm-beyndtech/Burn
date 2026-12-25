import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type Backlink, BacklinksSection } from "./BacklinksSection";

afterEach(cleanup);

const links: Backlink[] = [
  { from: "00_CASE.md", context: "The money starts at WAL-001." },
  { from: "WAL-002", context: "" },
  { from: "00_CASE.md", context: "WAL-001 again." },
];
const none = () => {};
const header = () => screen.getByRole("button", { name: /^Backlinks/ });
const rows = () => screen.queryAllByTestId("list-row");

describe("BacklinksSection", () => {
  it("lists each link with the words around it, a note that links twice twice", () => {
    render(<BacklinksSection links={links} onOpen={none} />);

    expect(header()).toHaveTextContent("3");
    expect(rows().map((row) => row.textContent)).toEqual([
      "00_CASE.mdThe money starts at WAL-001.",
      "WAL-002",
      "00_CASE.mdWAL-001 again.",
    ]);
    // The line is cut to fit; its title has all of it.
    expect(rows()[0]).toHaveAttribute("title", "The money starts at WAL-001.");
    expect(rows()[1]).not.toHaveAttribute("title");
  });

  it("ends a row with where the link is, and has the whole of it in the title", () => {
    const link = { from: "Timeline", context: "", at: "line 21", title: "Mentions it, line 21" };
    render(<BacklinksSection links={[link]} onOpen={none} />);

    expect(rows()[0]).toHaveTextContent("Timelineline 21");
    expect(rows()[0]).toHaveAttribute("title", "Mentions it, line 21");
  });

  it("opens the link that was pressed", () => {
    const onOpen = vi.fn();
    render(<BacklinksSection links={links} onOpen={onOpen} />);
    fireEvent.click(rows()[2] as HTMLElement);

    expect(onOpen).toHaveBeenCalledExactlyOnceWith(links[2]);
  });

  it("draws nothing when there are none, and claims no count while loading", () => {
    const { container, rerender } = render(<BacklinksSection links={[]} onOpen={none} />);
    expect(container).toBeEmptyDOMElement();

    rerender(<BacklinksSection links={[]} loading onOpen={none} />);
    expect(screen.getByTestId("loading-state")).toBeInTheDocument();
    expect(header()).toHaveTextContent(/^Backlinks$/);
  });

  it("collapses", () => {
    render(<BacklinksSection links={links} onOpen={none} />);
    fireEvent.click(header());

    expect(header()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("list")).toBeNull();
  });
});
