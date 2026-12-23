import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorState } from "./ErrorState";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const clipboard = (writeText: () => Promise<void>) => {
  const write = vi.fn(writeText);
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: write } });
  return write;
};
const copy = () => act(async () => void fireEvent.click(screen.getByRole("button")));

describe("ErrorState", () => {
  it("announces the title alone, with nothing to press", () => {
    render(<ErrorState title="The case couldn't be read" />);

    expect(screen.getByRole("alert")).toHaveTextContent(/^The case couldn't be read$/);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("tries again", () => {
    const onRetry = vi.fn();
    render(<ErrorState title="No answer" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("copies the detail word for word, and says so for a moment", async () => {
    vi.useFakeTimers();
    const write = clipboard(async () => {});
    render(<ErrorState title="No answer" detail={"429\nToo many requests"} />);
    await copy();

    expect(write).toHaveBeenCalledWith("429\nToo many requests");
    expect(screen.getByRole("button")).toHaveAccessibleName("Copied");
    act(() => vi.advanceTimersByTime(1_200));
    expect(screen.getByRole("button")).toHaveAccessibleName("Copy error");
  });

  it("says when the browser won't let it copy", async () => {
    clipboard(() => Promise.reject(new Error("denied")));
    render(<ErrorState title="No answer" detail="429" />);
    await copy();

    expect(screen.getByRole("button")).toHaveAccessibleName("Couldn't copy");
  });
});
