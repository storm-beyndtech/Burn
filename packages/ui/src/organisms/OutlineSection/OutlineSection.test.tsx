import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type Heading, OutlineSection } from "./OutlineSection";

afterEach(cleanup);

const headings: Heading[] = [
  { depth: 2, text: "Seen", id: "seen" },
  { depth: 3, text: "Notes", id: "notes" },
  { depth: 2, text: "Notes", id: "notes-1" },
];
const none = () => {};
const header = () => screen.getByRole("button", { name: "Outline" });

describe("OutlineSection", () => {
  it("lists the headings in order, each in by how far it is under the top one", () => {
    render(<OutlineSection headings={headings} onJump={none} />);
    const items = screen.getAllByRole("listitem");

    expect(items.map((item) => item.textContent)).toEqual(["Seen", "Notes", "Notes"]);
    expect(items.map((item) => item.style.getPropertyValue("--depth"))).toEqual(["0", "1", "0"]);
  });

  it("jumps to the heading that was pressed, though two say the same", () => {
    const onJump = vi.fn();
    render(<OutlineSection headings={headings} onJump={onJump} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Notes" })[1] as HTMLElement);

    expect(onJump).toHaveBeenCalledExactlyOnceWith(headings[2]);
  });

  it("says when there are none", () => {
    render(<OutlineSection headings={[]} onJump={none} />);

    expect(screen.getByTestId("empty-state")).toHaveTextContent("No headings");
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("collapses", () => {
    render(<OutlineSection headings={headings} onJump={none} />);
    fireEvent.click(header());

    expect(header()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("list")).toBeNull();
  });
});
