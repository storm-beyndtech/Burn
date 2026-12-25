import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
};
const row = () => screen.getByRole("button");

describe("ClaimRow", () => {
  it("gives the claim, its tier in words, its name and its confidence", () => {
    render(<ClaimRow {...props} name="CLM-002" />);

    expect(row()).toHaveAccessibleName(/^derived: WAL-001 paid the creator\./);
    expect(row()).toHaveTextContent("CLM-002");
    expect(screen.getByTestId("confidence")).toHaveTextContent("0.82");
    expect(row()).toHaveAttribute("data-tier", "derived");
  });

  it("counts its receipts, and the missing ones out loud", () => {
    const { rerender } = render(<ClaimRow {...props} />);
    expect(row()).toHaveTextContent("2 receipts1 missing");
    expect(row()).toHaveAttribute("data-gap");

    rerender(<ClaimRow {...props} receipts={receipts.slice(0, 1)} />);
    expect(row()).toHaveTextContent(/1 receipt$/);
    expect(row()).not.toHaveAttribute("data-gap");
  });

  it("never stands without a receipt and says nothing of it", () => {
    render(<ClaimRow {...props} receipts={[]} />);

    expect(row()).toHaveTextContent("no receipt");
    expect(row()).toHaveAttribute("data-gap");
  });

  it("doesn't repeat a gap its list has said, but still marks it", () => {
    render(<ClaimRow {...props} receipts={[]} gapSaid />);

    expect(row()).not.toHaveTextContent("receipt");
    expect(row()).toHaveAttribute("data-gap");
  });

  it("leaves out a confidence the case doesn't state", () => {
    render(<ClaimRow {...props} confidence={null} />);

    expect(screen.queryByTestId("confidence")).toBeNull();
  });

  it("opens the claim from anywhere on it", () => {
    const onOpen = vi.fn();
    render(<ClaimRow {...props} onOpen={onOpen} />);
    fireEvent.click(screen.getByText("WAL-001 paid the creator."));

    expect(onOpen).toHaveBeenCalledOnce();
  });
});
