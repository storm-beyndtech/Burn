import "@testing-library/jest-dom/vitest";
import { TooltipProvider } from "@burn/ui";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createViewsRegistry, defaultArrangement, placeholderViews } from "../src";
import { ActivityBar } from "../src/chrome/ActivityBar";
import type { Layout } from "../src/layout/layout";

// BW-07-33: Burn at the foot of the bar.

// jsdom has no WebGL, and sigma, which the shell's barrel brings, reads its constants as it loads.
vi.hoisted(() => {
  const constants = new Proxy({}, { get: () => 0 });
  const scope = globalThis as Record<string, unknown>;
  scope.WebGLRenderingContext ??= constants;
  scope.WebGL2RenderingContext ??= constants;
});

const state = { places: {}, active: undefined };
const layout = { subscribe: () => () => {}, getState: () => state } as unknown as Layout;
const views = createViewsRegistry(placeholderViews(defaultArrangement));
const bar = (mobile: boolean) =>
  render(
    <TooltipProvider>
      <ActivityBar layout={layout} views={views} mobile={mobile} />
    </TooltipProvider>,
  );

afterEach(cleanup);

it("ends with the mark, which has no name and is no button", () => {
  bar(false);
  const mark = screen.getByTestId("burn-mark");
  expect(screen.getByTestId("activity-bar").lastElementChild).toBe(mark);
  expect(mark).toHaveAttribute("aria-hidden", "true");
  expect(mark.closest("button, a")).toBeNull();
});

it("leaves the whole bar to the views on a phone", () => {
  bar(true);
  expect(screen.queryByTestId("burn-mark")).toBeNull();
});
