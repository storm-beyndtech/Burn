import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ListRow } from "./ListRow";

afterEach(cleanup);

const row = () => screen.getByRole("button");

describe("ListRow", () => {
  it("shows only what it is given", () => {
    render(<ListRow primary="WAL-001" />);

    expect(row()).toHaveTextContent(/^WAL-001$/);
    expect(screen.queryByTestId("icon")).toBeNull();
    expect(row()).not.toHaveAttribute("aria-current");
  });

  it("shows the icon, both lines and the meta", () => {
    render(<ListRow icon="wallet" primary="WAL-001" secondary="Funds the desk" meta="324" />);

    expect(screen.getByTestId("icon")).toHaveAttribute("data-icon", "wallet");
    expect(row()).toHaveTextContent("WAL-001Funds the desk324");
  });

  it("says which row is the current one", () => {
    render(<ListRow primary="WAL-001" selected />);

    expect(row()).toHaveAttribute("aria-current", "true");
  });

  it("runs onClick, and nothing while disabled", () => {
    const onClick = vi.fn();
    const { rerender } = render(<ListRow primary="WAL-001" onClick={onClick} />);
    fireEvent.click(row());
    expect(onClick).toHaveBeenCalledOnce();

    rerender(<ListRow primary="WAL-001" onClick={onClick} disabled />);
    fireEvent.click(row());
    expect(onClick).toHaveBeenCalledOnce();
    expect(row()).toHaveAttribute("aria-disabled", "true");
    expect(row()).not.toBeDisabled();
  });
});
