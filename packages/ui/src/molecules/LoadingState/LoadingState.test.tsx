import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoadingState } from "./LoadingState";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe("LoadingState", () => {
  it("holds the place of four rows, or as many as asked", () => {
    const { rerender } = render(<LoadingState />);
    expect(screen.getAllByTestId("skeleton")).toHaveLength(4);

    rerender(<LoadingState rows={9} />);
    expect(screen.getAllByTestId("skeleton")).toHaveLength(9);
  });

  it("shows its label only after 300ms", () => {
    render(<LoadingState label="Reading the case" />);
    wait(299);
    expect(screen.getByRole("status")).toHaveTextContent(/^$/);

    wait(1);
    expect(screen.getByRole("status")).toHaveTextContent("Reading the case");
  });

  it("says Loading when it isn't told what", () => {
    render(<LoadingState />);
    wait(300);

    expect(screen.getByRole("status")).toHaveTextContent("Loading");
  });
});
