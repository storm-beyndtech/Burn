import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type ClaimReceipt, ClaimRow, type ClaimRowProps } from "./ClaimRow";

afterEach(cleanup);

const receipts: ClaimReceipt[] = [
  { id: "OBS-014", type: "obs" },
  { id: "OBS-015", type: "obs", missing: true },
];
const props: ClaimRowProps = {
  text: "WAL-001 paid the creator.",
  tier: "derived",
  confidence: 0.82,
  receipts,
  onOpen: () => {},
  onOpenReceipt: () => {},
};
const row = () => screen.getByTestId("claim-row");
const claim = () => screen.getAllByRole("button")[0] as HTMLElement;

describe("ClaimRow", () => {
  it("gives the claim with its tier and its confidence", () => {
    render(<ClaimRow {...props} />);

    expect(within(claim()).getByTestId("evidence-tag")).toHaveAttribute("data-kind", "derived");
    expect(claim()).toHaveTextContent("WAL-001 paid the creator.");
    expect(within(claim()).getByTestId("confidence")).toHaveTextContent("0.82");
    expect(row()).toHaveAttribute("data-tier", "derived");
  });

  it("lists its receipts in order, with the missing one in its place as a gap", () => {
    const { rerender } = render(<ClaimRow {...props} />);
    const chips = within(screen.getByRole("list", { name: "Receipts" })).getAllByRole("button");
    expect(chips.map((chip) => chip.textContent)).toEqual([
      "observation OBS-014",
      "Missing observation OBS-015",
    ]);
    expect(row()).toHaveAttribute("data-gap");

    rerender(<ClaimRow {...props} receipts={receipts.slice(0, 1)} />);
    expect(row()).not.toHaveAttribute("data-gap");
  });

  it("never stands without a receipt and says nothing of it", () => {
    render(<ClaimRow {...props} receipts={[]} />);

    expect(row()).toHaveTextContent("No receipt. Nothing in the case backs this yet.");
    expect(row()).toHaveAttribute("data-gap");
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("says when the case doesn't state a confidence", () => {
    render(<ClaimRow {...props} confidence={null} />);

    expect(screen.getByTestId("confidence")).toHaveTextContent("not stated");
  });

  it("opens the claim, or the receipt that was pressed", () => {
    const onOpen = vi.fn();
    const onOpenReceipt = vi.fn();
    render(<ClaimRow {...props} onOpen={onOpen} onOpenReceipt={onOpenReceipt} />);
    fireEvent.click(claim());
    expect(onOpen).toHaveBeenCalledOnce();
    expect(onOpenReceipt).not.toHaveBeenCalled();

    fireEvent.click(screen.getAllByTestId("receipt-chip")[1] as HTMLElement);
    expect(onOpenReceipt).toHaveBeenCalledExactlyOnceWith(receipts[1]);
    expect(onOpen).toHaveBeenCalledOnce();
  });
});
