import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "../../atoms/Tooltip";
import { SubjectHeader, type SubjectHeaderProps } from "./SubjectHeader";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const show = (props: Partial<SubjectHeaderProps> = {}) =>
  render(
    <TooltipProvider>
      <SubjectHeader kind="Wallet" title="WAL-001" {...props} />
    </TooltipProvider>,
  );

describe("SubjectHeader", () => {
  it("says what sort of thing it is, and names it in the pane's heading", () => {
    show();
    expect(screen.getByTestId("subject-header")).toHaveTextContent("WalletWAL-001");
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(/^WAL-001$/);
  });

  it("draws no line it has nothing for", () => {
    show();
    expect(screen.getByTestId("subject-header").children).toHaveLength(2);
    expect(screen.queryByRole("button")).toBeNull();
    cleanup();

    show({ marks: <b>Funder</b>, note: "Paid eight creators." });
    expect(screen.getByTestId("subject-header").children).toHaveLength(4);
    expect(screen.getByText("Paid eight creators.")).toBeInTheDocument();
  });

  it("copies the whole value, and closes", () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const onClose = vi.fn();
    show({ copyValue: "GeUnfVQF", onClose });
    fireEvent.click(screen.getByRole("button", { name: /copy/i }));
    expect(writeText).toHaveBeenCalledExactlyOnceWith("GeUnfVQF");

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("opens the file it is written in, when it has one", () => {
    const onOpenFile = vi.fn();
    show({ onOpenFile });
    fireEvent.click(screen.getByRole("button", { name: "Open the file" }));
    expect(onOpenFile).toHaveBeenCalledOnce();
  });
});
