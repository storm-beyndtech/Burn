import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type Claim, ClaimsSection } from "./ClaimsSection";

afterEach(cleanup);

const claim = (id: string, tier: Claim["tier"], receipts: Claim["receipts"] = []): Claim => ({
  id,
  text: `${id} says so`,
  tier,
  confidence: 0.5,
  receipts,
});
const claims = [
  claim("CLM-1", "hypothesis"),
  claim("CLM-2", "observed", [{ id: "OBS-014", type: "obs" }]),
  claim("CLM-3", "derived"),
  claim("CLM-4", "observed"),
];
const none = () => {};
const header = () => screen.getByRole("button", { name: /^Claims/ });
const tiers = () =>
  screen.queryAllByTestId("claims-tier").map((group) => [
    group.dataset.tier,
    ...within(group)
      .queryAllByTestId("claim-row")
      .map((row) => `${row.dataset.tier} ${/CLM-\d/.exec(row.textContent ?? "")?.[0]}`),
  ]);

describe("ClaimsSection", () => {
  it("keeps the tiers apart, observed first, each in the case's order", () => {
    render(<ClaimsSection claims={claims} onOpen={none} onOpenReceipt={none} />);

    expect(header()).toHaveTextContent("4");
    expect(tiers()).toEqual([
      ["observed", "observed CLM-2", "observed CLM-4"],
      ["derived", "derived CLM-3"],
      ["hypothesis", "hypothesis CLM-1"],
    ]);
    expect(screen.getAllByRole("heading", { level: 4 })).toHaveLength(3);
    expect(screen.getByRole("list", { name: /Observed/ })).toBeInTheDocument();
  });

  it("says a tier has none, so a case with nothing observed shows it", () => {
    render(<ClaimsSection claims={claims.slice(0, 1)} onOpen={none} onOpenReceipt={none} />);

    expect(tiers()).toEqual([["observed"], ["derived"], ["hypothesis", "hypothesis CLM-1"]]);
    expect(screen.getAllByTestId("claims-tier")[0]).toHaveTextContent("None");
  });

  it("opens the claim that was pressed, or its receipt", () => {
    const onOpen = vi.fn();
    const onOpenReceipt = vi.fn();
    render(<ClaimsSection claims={claims} onOpen={onOpen} onOpenReceipt={onOpenReceipt} />);
    fireEvent.click(screen.getByRole("button", { name: /CLM-3/ }));
    fireEvent.click(screen.getByTestId("receipt-chip"));

    expect(onOpen).toHaveBeenCalledExactlyOnceWith(claims[2]);
    expect(onOpenReceipt).toHaveBeenCalledExactlyOnceWith(claims[1]?.receipts[0], claims[1]);
  });

  it("says when there are none, and claims no count while loading", () => {
    const { rerender } = render(<ClaimsSection claims={[]} onOpen={none} onOpenReceipt={none} />);
    expect(screen.getByTestId("empty-state")).toHaveTextContent("No claims");
    expect(tiers()).toEqual([]);

    rerender(<ClaimsSection claims={[]} loading onOpen={none} onOpenReceipt={none} />);
    expect(screen.getByTestId("loading-state")).toBeInTheDocument();
    expect(header()).toHaveTextContent(/^Claims$/);
  });

  it("shows an error over anything else, and tries again only when it can", () => {
    const onRetry = vi.fn();
    const props = { claims, onOpen: none, onOpenReceipt: none, error: "EACCES" };
    const { rerender } = render(<ClaimsSection {...props} loading onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("EACCES");
    expect(tiers()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();

    rerender(<ClaimsSection {...props} />);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("collapses", () => {
    render(<ClaimsSection claims={claims} onOpen={none} onOpenReceipt={none} />);
    fireEvent.click(header());

    expect(header()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("list")).toBeNull();
  });
});
