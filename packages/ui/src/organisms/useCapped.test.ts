import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useCapped } from "./useCapped";

const list = (length: number) => Array.from({ length }, (_, index) => index);

describe("useCapped", () => {
  it("shows the first few, then a step more each time", () => {
    const items = list(40);
    const { result } = renderHook(() => useCapped(items, 5));
    expect(result.current).toMatchObject({ shown: list(5), left: 35, next: 25 });

    act(() => result.current.more());
    expect(result.current).toMatchObject({ shown: list(30), left: 10, next: 10 });
    act(() => result.current.more());
    expect(result.current).toMatchObject({ shown: items, left: 0 });
  });

  it("shows a list barely longer than the cap whole", () => {
    const items = list(7);
    expect(renderHook(() => useCapped(items, 5)).result.current.left).toBe(0);
  });

  it("starts short again on a new list", () => {
    const { result, rerender } = renderHook(({ items }) => useCapped(items, 5), {
      initialProps: { items: list(20) },
    });
    act(() => result.current.more());
    expect(result.current.left).toBe(0);

    rerender({ items: list(20) });
    expect(result.current.left).toBe(15);
  });
});
