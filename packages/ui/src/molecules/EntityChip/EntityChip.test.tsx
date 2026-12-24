import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EntityChip } from "./EntityChip";

afterEach(cleanup);

const wallet = "GeUnfVQFq3pWbTjvbz2AAbsjtyvAa1F3";
const chip = () => screen.getByRole("button");
const icon = () => screen.getByTestId("icon").getAttribute("data-icon");
const none = () => {};

describe("EntityChip", () => {
  it.each([
    ["wallet", "wallet", "wallet"],
    ["token", "token", "token"],
    ["program", "program", "program"],
    ["tx", "transaction", "transaction"],
  ] as const)("names a %s in full", (kind, word, glyph) => {
    render(<EntityChip kind={kind} id={wallet} onOpen={none} />);

    expect(chip().textContent).toBe(`${word} ${wallet}`);
    expect(icon()).toBe(glyph);
  });

  it("goes by the case's name when it has one, and keeps the address in the tooltip", async () => {
    render(<EntityChip kind="wallet" id={wallet} label="WAL-001" onOpen={none} />);
    expect(chip().textContent).toBe("wallet WAL-001");

    act(() => chip().focus());
    expect(await screen.findByRole("tooltip")).toHaveTextContent(wallet);
  });

  it("says how the case knows about it", () => {
    render(
      <EntityChip kind="wallet" id={wallet} label="WAL-001" evidence="derived" onOpen={none} />,
    );

    expect(chip()).toHaveAccessibleName("wallet WAL-001 , Derived");
  });

  it("opens, never submits a form, and does nothing when disabled", () => {
    const onOpen = vi.fn();
    const onSubmit = vi.fn((event) => event.preventDefault());
    const { rerender } = render(
      <form onSubmit={onSubmit}>
        <EntityChip kind="wallet" id={wallet} onOpen={onOpen} />
      </form>,
    );
    fireEvent.click(chip());
    expect(onOpen).toHaveBeenCalledExactlyOnceWith();
    expect(onSubmit).not.toHaveBeenCalled();

    rerender(<EntityChip kind="wallet" id={wallet} disabled onOpen={onOpen} />);
    fireEvent.click(chip());
    expect(onOpen).toHaveBeenCalledOnce();
    expect(chip()).toHaveAttribute("aria-disabled", "true");
    expect(chip()).not.toBeDisabled();
  });
});
