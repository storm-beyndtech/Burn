import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "./App";

afterEach(cleanup);

describe("App", () => {
  it("renders the workstation name in the main region", () => {
    render(<App />);

    expect(screen.getByRole("main")).toHaveTextContent("Burn Workstation");
    expect(screen.getByTestId("app-root")).toBeVisible();
  });
});
