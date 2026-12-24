import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { PropertyRow } from "./PropertyRow";

afterEach(cleanup);

const show = (row: ReactNode) => render(<dl>{row}</dl>);

describe("PropertyRow", () => {
  it("pairs a label with its value", () => {
    show(<PropertyRow label="Kind">Wallet</PropertyRow>);

    expect(screen.getByRole("term")).toHaveTextContent("Kind");
    expect(screen.getByRole("definition")).toHaveTextContent("Wallet");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("copies when it has something to copy", () => {
    show(
      <PropertyRow label="Address" copyValue="GeUnfVQFq3">
        GeUn…
      </PropertyRow>,
    );

    expect(screen.getByRole("definition")).toContainElement(
      screen.getByRole("button", { name: "Copy" }),
    );
  });

  it.each([undefined, null, "", false])("shows %s as none, with nothing to copy", (children) => {
    show(
      <PropertyRow label="Label" copyValue="x">
        {children}
      </PropertyRow>,
    );

    expect(screen.getByRole("definition")).toHaveTextContent(/^none$/);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows a zero as a zero", () => {
    show(<PropertyRow label="Launches">{0}</PropertyRow>);

    expect(screen.getByRole("definition")).toHaveTextContent(/^0$/);
  });
});
