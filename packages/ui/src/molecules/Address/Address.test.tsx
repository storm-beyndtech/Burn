import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Address } from "./Address";

afterEach(cleanup);

const wallet = "GeUnfVQFq3pWbTjvbz2AAbsjtyvAa1F3";
const root = () => screen.getByTestId("address");
const hidden = () => screen.getByTestId("visually-hidden").textContent;

describe("Address", () => {
  it("shows four characters at each end, and keeps the whole address in the page", () => {
    render(<Address value={wallet} />);

    expect(hidden()).toBe(wallet.slice(4, -4));
    expect(root().textContent).toBe(wallet);
  });

  it("takes other lengths", () => {
    render(<Address value={wallet} head={8} tail={6} />);

    expect(hidden()).toBe(wallet.slice(8, -6));
  });

  it("says what it is, and the whole of it, in the tooltip", async () => {
    render(<Address value={wallet} kind="wallet" />);
    fireEvent.focus(root());

    expect(await screen.findByRole("tooltip")).toHaveTextContent(`Wallet ${wallet}`);
    expect(root()).toHaveAttribute("data-kind", "wallet");
  });

  it("says when there is none: an address, or a signature", () => {
    const { rerender } = render(<Address value=" " />);
    expect(root()).toHaveTextContent("no address");
    expect(root()).toHaveAttribute("data-empty");

    rerender(<Address value="" kind="tx" />);
    expect(root()).toHaveTextContent("no signature");
  });
});
