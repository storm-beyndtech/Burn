import "@testing-library/jest-dom/vitest";
import { ThemeProvider } from "@burn/themes";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { App } from "./App";

beforeAll(() => {
  // jsdom has no ResizeObserver; dockview and the scroll areas only need it to exist.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(cleanup);

describe("App", () => {
  it("renders the frame: title bar, view rail, workspace and status bar", () => {
    // As main.tsx mounts it: the status bar names the theme in use.
    render(
      <ThemeProvider>
        <App />
      </ThemeProvider>,
    );

    expect(screen.getByRole("banner")).toHaveTextContent("Burn Workstation");
    expect(screen.getByRole("navigation", { name: "Views" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toHaveTextContent("Burn Dark");
  });
});
