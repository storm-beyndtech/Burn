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
    render(<ClaimsSection claims={claims} onOpen={none} />);

    expect(tiers()).toEqual([
      ["observed", "observed CLM-2", "observed CLM-4"],
      ["derived", "derived CLM-3"],
      ["hypothesis", "hypothesis CLM-1"],
    ]);
    expect(screen.getAllByRole("heading", { level: 4 })).toHaveLength(3);
    expect(screen.getByRole("list", { name: /Observed/ })).toBeInTheDocument();
  });

  it("draws only the tiers that have a claim, each with its count", () => {
    render(<ClaimsSection claims={claims.slice(0, 2)} onOpen={none} />);

    expect(tiers()).toEqual([
      ["observed", "observed CLM-2"],
      ["hypothesis", "hypothesis CLM-1"],
    ]);
    expect(screen.getAllByRole("heading", { level: 4 })[0]).toHaveTextContent("Observed1");
  });

  it("says once that a tier has no receipts, instead of on each of its claims", () => {
    const { rerender } = render(
      <ClaimsSection claims={claims.slice(2).concat(claim("CLM-5", "derived"))} onOpen={none} />,
    );
    const [observed, derived] = screen.getAllByRole("heading", { level: 4 });
    // One claim says it itself.
    expect(observed).toHaveTextContent("Observed1");
    expect(derived).toHaveTextContent("Derivedno receipts2");
    expect(screen.getAllByText("no receipt")).toHaveLength(1);

    // With a receipt anywhere in the tier, each claim without one says so.
    rerender(<ClaimsSection claims={[claims[1] as Claim, claims[3] as Claim]} onOpen={none} />);
    expect(screen.queryByText("no receipts")).toBeNull();
    expect(screen.getAllByText("no receipt")).toHaveLength(1);
  });

  it("opens the claim that was pressed", () => {
    const onOpen = vi.fn();
    render(<ClaimsSection claims={claims} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole("button", { name: /CLM-3/ }));

    expect(onOpen).toHaveBeenCalledExactlyOnceWith(claims[2]);
  });

  it("lists a few of a long tier, and more when asked", () => {
    const many = Array.from({ length: 9 }, (_, index) => claim(`CLM-${index}`, "derived"));
    render(<ClaimsSection claims={many} onOpen={none} />);
    expect(screen.getAllByTestId("claim-row")).toHaveLength(4);

    fireEvent.click(screen.getByRole("button", { name: "Show 5 more" }));
    expect(screen.getAllByTestId("claim-row")).toHaveLength(9);
    expect(screen.queryByRole("button", { name: /more/ })).toBeNull();
  });

  it("draws nothing when there are none, and holds the place while loading", () => {
    const { container, rerender } = render(<ClaimsSection claims={[]} onOpen={none} />);
    expect(container).toBeEmptyDOMElement();

    rerender(<ClaimsSection claims={[]} loading onOpen={none} />);
    expect(screen.getByTestId("loading-state")).toBeInTheDocument();
  });

  it("shows an error over anything else, and tries again only when it can", () => {
    const onRetry = vi.fn();
    const props = { claims, onOpen: none, error: "EACCES" };
    const { rerender } = render(<ClaimsSection {...props} loading onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("EACCES");
    expect(tiers()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();

    rerender(<ClaimsSection {...props} />);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("collapses", () => {
    render(<ClaimsSection claims={claims} onOpen={none} />);
    fireEvent.click(header());

    expect(header()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("list")).toBeNull();
  });
});
