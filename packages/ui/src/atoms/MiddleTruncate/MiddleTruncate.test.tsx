import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MiddleTruncate } from "./MiddleTruncate";

afterEach(cleanup);

const address = "GeUnfVQFq3pWbTjvbz2AAbsjtyvAa1F3";
const root = () => screen.getByTestId("middle-truncate");
/** What is hidden, or undefined when all of it shows. */
const hidden = () => screen.queryByTestId("visually-hidden")?.textContent ?? undefined;

describe("MiddleTruncate", () => {
  it("shows four characters at each end, and keeps the whole value in the page", () => {
    render(<MiddleTruncate value={address} />);

    expect(hidden()).toBe(address.slice(4, -4));
    expect(root().textContent).toBe(address);
  });

  it("takes other lengths, and none at all", () => {
    const { rerender } = render(<MiddleTruncate value={address} head={8} tail={2} />);
    expect(hidden()).toBe(address.slice(8, -2));

    rerender(<MiddleTruncate value={address} tail={0} />);
    expect(hidden()).toBe(address.slice(4));

    rerender(<MiddleTruncate value={address} head={0} />);
    expect(hidden()).toBe(address.slice(0, -4));
    expect(root().textContent).toBe(address);
  });

  it("leaves a value alone when shortening saves nothing", () => {
    const { rerender } = render(<MiddleTruncate value="OBS-014" />);
    expect(hidden()).toBeUndefined();

    rerender(<MiddleTruncate value="123456789" />);
    expect(hidden()).toBeUndefined();
    expect(root()).toHaveTextContent("123456789");

    rerender(<MiddleTruncate value="1234567890" />);
    expect(hidden()).toBe("56");
  });

  it("never cuts a character in half", () => {
    render(<MiddleTruncate value="🔥🔥🔥🔥🔥🔥" head={1} tail={1} />);

    expect(hidden()).toBe("🔥🔥🔥🔥");
  });

  it("takes a ref and attributes, so a tooltip can wrap it", () => {
    let element: HTMLSpanElement | null = null;
    render(
      <MiddleTruncate
        value={address}
        id="payer"
        ref={(node) => {
          element = node;
        }}
      />,
    );

    expect(root()).toHaveAttribute("id", "payer");
    expect(element).toBe(root());
  });
});
