import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CopyableValue } from "./CopyableValue";

const writeText = vi.fn<(text: string) => Promise<void>>();
beforeEach(() => {
  vi.useFakeTimers();
  writeText.mockReset().mockResolvedValue();
  vi.stubGlobal("navigator", { clipboard: { writeText } });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const button = () => screen.getByRole("button", { name: "Copy" });
const said = () => screen.getByRole("status").textContent;
const press = () => act(async () => void fireEvent.click(button()));
const pass = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

describe("CopyableValue", () => {
  it("copies the whole value, whatever it shows, and says so for 1200ms", async () => {
    render(<CopyableValue value="GeUnfVQFq3" display="GeUn…" />);
    expect(screen.getByTestId("copyable-value")).toHaveTextContent("GeUn…");
    expect(said()).toBe("");
    await press();

    expect(writeText).toHaveBeenCalledExactlyOnceWith("GeUnfVQFq3");
    expect(said()).toBe("Copied");
    await pass(1199);
    expect(said()).toBe("Copied");
    await pass(1);
    expect(said()).toBe("");
  });

  it("shows the value when it has nothing else to show", () => {
    render(<CopyableValue value="OBS-014" />);

    expect(screen.getByTestId("mono")).toHaveTextContent("OBS-014");
  });

  it("says when it couldn't, and never that it did", async () => {
    writeText.mockRejectedValue(new Error("blocked"));
    render(<CopyableValue value="OBS-014" />);
    await press();

    expect(said()).toBe("Couldn't copy");
  });

  it("starts the time again on a second press", async () => {
    render(<CopyableValue value="OBS-014" />);
    await press();
    await pass(1000);
    await press();
    await pass(1000);

    expect(said()).toBe("Copied");
  });
});
