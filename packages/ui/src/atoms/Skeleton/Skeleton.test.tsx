import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Skeleton } from "./Skeleton";

afterEach(cleanup);

const root = () => screen.getByTestId("skeleton");

describe("Skeleton", () => {
  it("is one full-width line, hidden from screen readers", () => {
    render(<Skeleton />);

    expect(root().children).toHaveLength(1);
    expect(root()).toHaveAttribute("aria-hidden", "true");
    expect(root().style.getPropertyValue("--width")).toBe("100%");
    expect(root().style.getPropertyValue("--height")).toBe("var(--icon-sm)");
  });

  it("takes a width, a height by token name and a number of lines", () => {
    render(<Skeleton width="40%" height="rowHeight" lines={3} />);

    expect(root().children).toHaveLength(3);
    expect(root().style.getPropertyValue("--width")).toBe("40%");
    expect(root().style.getPropertyValue("--height")).toBe("var(--row-height)");
  });
});
