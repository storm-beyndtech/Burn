import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "./Button";

afterEach(cleanup);

const button = () => screen.getByRole("button");

describe("Button", () => {
  it.each(["primary", "secondary", "ghost", "danger"] as const)("draws %s", (variant) => {
    render(<Button variant={variant}>Verify</Button>);

    expect(button()).toHaveAccessibleName("Verify");
    expect(button().className).toMatch(new RegExp(`_${variant}_`));
  });

  it("is md unless told sm, and never submits a form", () => {
    const { rerender } = render(<Button variant="ghost">Copy</Button>);
    expect(button().className).toMatch(/_md_/);
    expect(button()).toHaveAttribute("type", "button");

    rerender(
      <Button variant="ghost" size="sm">
        Copy
      </Button>,
    );
    expect(button().className).toMatch(/_sm_/);
  });

  it("draws an icon on either side, neither in its name", () => {
    render(
      <Button variant="secondary" iconStart="copy" iconEnd="external-link">
        Receipt
      </Button>,
    );

    const icons = screen.getAllByTestId("icon").map((icon) => icon.getAttribute("data-icon"));
    expect(icons).toEqual(["copy", "external-link"]);
    expect(button()).toHaveAccessibleName("Receipt");
  });

  it("runs onClick", () => {
    const onClick = vi.fn();
    render(
      <Button variant="primary" onClick={onClick}>
        Verify
      </Button>,
    );
    fireEvent.click(button());

    expect(onClick).toHaveBeenCalledOnce();
  });

  it.each([
    ["disabled", { disabled: true }],
    ["loading", { loading: true }],
  ] as const)("stays focusable and does nothing while %s", (_, props) => {
    const onClick = vi.fn();
    render(
      <Button variant="primary" onClick={onClick} {...props}>
        Verify
      </Button>,
    );
    fireEvent.click(button());

    expect(onClick).not.toHaveBeenCalled();
    expect(button()).toHaveAttribute("aria-disabled", "true");
    expect(button()).not.toBeDisabled();
  });

  it("says when it is busy", () => {
    render(
      <Button variant="primary" loading>
        Verify
      </Button>,
    );

    expect(button()).toHaveAttribute("aria-busy", "true");
  });
});
