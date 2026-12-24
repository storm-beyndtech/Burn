import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReceiptChip } from "./ReceiptChip";

afterEach(cleanup);

const signature = `5Kq9${"bT3x".repeat(20)}Zt7W`;
const chip = () => screen.getByRole("button");
const icon = () => screen.getByTestId("icon").getAttribute("data-icon");

describe("ReceiptChip", () => {
  it.each([
    ["obs", "OBS-014", "observation", "observation"],
    ["tx", signature, "transaction", "transaction"],
    ["url", "https://solscan.io/tx/5Kq9", "link", "external-link"],
    ["file", "receipts/TX-0001.json", "file", "receipt"],
  ] as const)("names a source of type %s in full", (sourceType, sourceId, word, glyph) => {
    render(<ReceiptChip sourceId={sourceId} sourceType={sourceType} onOpen={() => {}} />);

    expect(chip().textContent).toBe(`${word} ${sourceId}`);
    expect(icon()).toBe(glyph);
  });

  it("shortens a signature to its ends, and shows an observation's ID whole", () => {
    const { rerender } = render(
      <ReceiptChip sourceId={signature} sourceType="tx" onOpen={() => {}} />,
    );
    expect(screen.getByTestId("middle-truncate")).toHaveAttribute("data-shortened");

    rerender(<ReceiptChip sourceId="OBS-014" sourceType="obs" onOpen={() => {}} />);
    expect(screen.getByTestId("middle-truncate")).not.toHaveAttribute("data-shortened");
  });

  it("says when it is missing, and still opens", () => {
    const onOpen = vi.fn();
    render(<ReceiptChip sourceId="OBS-014" sourceType="obs" missing onOpen={onOpen} />);
    fireEvent.click(chip());

    expect(chip().textContent).toBe("Missing observation OBS-014");
    expect(chip()).toHaveAttribute("data-missing");
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("opens with nothing passed on, and never submits a form", () => {
    const onOpen = vi.fn();
    const onSubmit = vi.fn((event) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <ReceiptChip sourceId="OBS-014" sourceType="obs" onOpen={onOpen} />
      </form>,
    );
    fireEvent.click(chip());

    expect(onOpen).toHaveBeenCalledOnce();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows the whole signature on focus", async () => {
    render(<ReceiptChip sourceId={signature} sourceType="tx" onOpen={() => {}} />);
    act(() => chip().focus());

    expect(await screen.findByRole("tooltip")).toHaveTextContent(signature);
  });
});
