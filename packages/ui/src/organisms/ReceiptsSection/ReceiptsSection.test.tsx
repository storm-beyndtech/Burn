import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type Receipt, ReceiptsSection } from "./ReceiptsSection";

afterEach(cleanup);

const receipts: Receipt[] = [
  { id: "OBS-014", type: "obs" },
  { id: "OBS-015", type: "obs", missing: true },
  { id: "https://example.org/a", type: "url" },
];
const none = () => {};
const header = () => screen.getByRole("button", { name: /^Receipts/ });
const chips = () => screen.queryAllByTestId("receipt-chip").map((chip) => chip.textContent);

describe("ReceiptsSection", () => {
  it("lists the receipts in order, with the missing one in its place", () => {
    render(<ReceiptsSection receipts={receipts} onOpen={none} />);

    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("Receipts");
    expect(header()).toHaveTextContent("3");
    expect(chips()).toEqual([
      "observation OBS-014",
      "Missing observation OBS-015",
      "link https://example.org/a",
    ]);
  });

  it("counts what is missing, and says nothing when nothing is", () => {
    const { rerender } = render(<ReceiptsSection receipts={receipts} onOpen={none} />);
    expect(screen.getByRole("note")).toHaveTextContent("1 receipt is missing");

    rerender(
      <ReceiptsSection
        receipts={receipts.map((receipt) => ({ ...receipt, missing: true }))}
        onOpen={none}
      />,
    );
    expect(screen.getByRole("note")).toHaveTextContent("3 receipts are missing");

    rerender(<ReceiptsSection receipts={receipts.slice(0, 1)} onOpen={none} />);
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("opens the receipt that was pressed", () => {
    const onOpen = vi.fn();
    render(<ReceiptsSection receipts={receipts} onOpen={onOpen} />);
    fireEvent.click(screen.getAllByTestId("receipt-chip")[1] as HTMLElement);

    expect(onOpen).toHaveBeenCalledExactlyOnceWith(receipts[1]);
  });

  it("lists a source cited twice, twice", () => {
    const twice = [receipts[0], receipts[0]] as Receipt[];
    render(<ReceiptsSection receipts={twice} onOpen={none} />);

    expect(chips()).toHaveLength(2);
  });

  it("says when there are none", () => {
    render(<ReceiptsSection receipts={[]} onOpen={none} />);

    expect(screen.getByTestId("empty-state")).toHaveTextContent("No receipts");
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("holds the place while loading, and claims no count", () => {
    render(<ReceiptsSection receipts={[]} loading onOpen={none} />);

    expect(screen.getByTestId("loading-state")).toBeInTheDocument();
    expect(screen.queryByTestId("empty-state")).toBeNull();
    expect(header()).toHaveTextContent(/^Receipts$/);
  });

  it("shows an error over anything else, and tries again only when it can", () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <ReceiptsSection
        receipts={receipts}
        loading
        error="EACCES"
        onRetry={onRetry}
        onOpen={none}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("EACCES");
    expect(chips()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();

    rerender(<ReceiptsSection receipts={receipts} error="EACCES" onOpen={none} />);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("collapses", () => {
    render(<ReceiptsSection receipts={receipts} onOpen={none} />);
    fireEvent.click(header());

    expect(header()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("list")).toBeNull();
  });
});
