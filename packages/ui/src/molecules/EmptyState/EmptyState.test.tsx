import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmptyState } from "./EmptyState";

afterEach(cleanup);

describe("EmptyState", () => {
  it("shows its icon and title alone", () => {
    render(<EmptyState icon="hypothesis" title="No hypotheses yet" />);

    expect(screen.getByTestId("icon")).toHaveAttribute("data-icon", "hypothesis");
    expect(screen.getByTestId("empty-state")).toHaveTextContent(/^No hypotheses yet$/);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("adds the body and an action that runs", () => {
    const onClick = vi.fn();
    render(
      <EmptyState
        icon="wallet"
        title="No wallets"
        body="Paste an address to start."
        action={{ label: "Fetch a wallet", onClick }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Fetch a wallet" }));

    expect(screen.getByText("Paste an address to start.")).toBeInTheDocument();
    expect(onClick).toHaveBeenCalledOnce();
  });
});
