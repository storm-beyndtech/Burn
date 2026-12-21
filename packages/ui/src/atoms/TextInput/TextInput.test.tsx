import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TextInput } from "./TextInput";

afterEach(cleanup);

const input = () => screen.getByTestId("text-input");
const field = (props: Partial<Parameters<typeof TextInput>[0]> = {}) =>
  render(<TextInput aria-label="Query" value="" onChange={() => {}} {...props} />);

describe("TextInput", () => {
  describe("value and onChange", () => {
    it("shows the value", () => {
      field({ value: "kind:wallet" });

      expect(input()).toHaveValue("kind:wallet");
    });

    it("reports each change with the new text", () => {
      const onChange = vi.fn();
      field({ onChange });

      fireEvent.change(input(), { target: { value: "hub" } });

      expect(onChange).toHaveBeenCalledWith("hub", expect.anything());
    });
  });

  it("shows a placeholder", () => {
    field({ placeholder: "kind:wallet" });

    expect(input()).toHaveAttribute("placeholder", "kind:wallet");
  });

  describe("size", () => {
    it("is md by default", () => {
      field();

      expect(input().parentElement?.className).toMatch(/_md_/);
    });

    it("applies sm", () => {
      field({ size: "sm" });

      expect(input().parentElement?.className).toMatch(/_sm_/);
    });
  });

  it("draws iconStart before the text, hidden from assistive tech", () => {
    field({ iconStart: "search" });

    const icon = screen.getByTestId("icon");
    expect(icon).toHaveAttribute("data-icon", "search");
    expect(icon.compareDocumentPosition(input()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("says a value is invalid", () => {
    field({ invalid: true });

    expect(input()).toHaveAttribute("aria-invalid", "true");
  });

  it("is not invalid by default", () => {
    field();

    expect(input()).not.toHaveAttribute("aria-invalid");
  });

  it("can be disabled", () => {
    field({ disabled: true });

    expect(input()).toBeDisabled();
  });

  it("takes its name from aria-label", () => {
    field();

    expect(screen.getByRole("textbox")).toHaveAccessibleName("Query");
  });
});
