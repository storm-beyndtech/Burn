// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { buildIndex } from "@burn/case-model";
import { builtinThemes, type SigmaSkin, sigmaSkin } from "@burn/themes";
import { TooltipProvider } from "@burn/ui";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createSelectionStore } from "../src/store/selection";
import { OperationMap } from "../src/views/OperationMap";
import type { FlowFrame, Frame } from "./map-canvas";
import { givePanels } from "./map-canvas";
import { promoterCase } from "./promoter-case";

/**
 * BW-06-52: the dots along a picked path move on a canvas of their own, so while they are all that
 * moves the map isn't drawn again.
 */
vi.mock("sigma", () => ({ default: class {} }));
vi.mock("sigma/rendering", () => ({}));
const drawn = vi.hoisted(() => ({
  maps: [] as Frame[],
  flows: [] as FlowFrame[],
  webgl: { ready: true },
}));
vi.mock("../src/views/OperationMap/renderer", async (original) => {
  const { recordFrames } = await import("./map-canvas");
  return recordFrames(await original<object>(), drawn.maps, drawn.flows);
});
vi.mock("../src/views/OperationMap/links", async (original) => ({
  ...(await original<object>()),
  createLinkCanvas: () => ({ ...drawn.webgl, draw() {}, kill() {} }),
}));

const { files, named } = promoterCase();
const index = buildIndex(files);
const skin = sigmaSkin(builtinThemes[0] as (typeof builtinThemes)[number]) as SigmaSkin;

beforeAll(givePanels);
beforeEach(() => {
  drawn.maps.length = 0;
  drawn.flows.length = 0;
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

/** The map at rest, on a clock the test moves; then a wallet is picked. */
async function pick() {
  const store = createSelectionStore();
  render(
    <TooltipProvider>
      <OperationMap index={index} skin={skin} store={store} />
    </TooltipProvider>,
  );
  await waitFor(() => expect(drawn.maps.length).toBeGreaterThan(0));
  await new Promise((rest) => setTimeout(rest, 100));
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  act(() => store.getState().select([`wallet:solana:${named.COLLECTOR}`]));
  act(() => void vi.advanceTimersByTime(200));
  const canvases = [...screen.getByTestId("operation-stage").querySelectorAll("canvas")];
  return { links: canvases[0], dots: canvases[1], top: canvases[2] };
}

describe("the current's canvas", () => {
  it("moves the dots without drawing the map again, and rests", async () => {
    drawn.webgl.ready = true;
    const { dots } = await pick();
    const maps = drawn.maps.length;
    const before = drawn.flows.length;
    expect(before).toBeGreaterThan(5);
    vi.advanceTimersByTime(1_000);
    expect(drawn.maps).toHaveLength(maps);
    expect(drawn.flows.length - before).toBeGreaterThan(50);
    expect(drawn.flows.every(({ canvas }) => canvas === dots)).toBe(true);
    const run = drawn.flows.map(({ state }) => state.travel);
    expect(run).toEqual([...run].sort((a, b) => a - b));

    vi.advanceTimersByTime(4_000);
    // The last frame clears them; after it nothing is drawn at all.
    expect(drawn.flows.at(-1)?.state.flow).toEqual([]);
    const rested = drawn.flows.length;
    vi.advanceTimersByTime(1_000);
    expect(drawn.flows).toHaveLength(rested);
    expect(drawn.maps).toHaveLength(maps);
  });

  it("puts them on the top canvas where there is no WebGL, and takes them off it", async () => {
    drawn.webgl.ready = false;
    const { top } = await pick();
    const maps = drawn.maps.length;
    vi.advanceTimersByTime(1_000);
    expect(drawn.flows.length).toBeGreaterThan(50);
    expect(drawn.flows.every(({ canvas }) => canvas === top)).toBe(true);
    expect(drawn.maps.length - maps).toBeGreaterThan(50);

    vi.advanceTimersByTime(4_000);
    // The map is drawn once more after the last dots, so none stay behind.
    const dots = drawn.flows.length;
    const rested = drawn.maps.length;
    expect(rested - maps).toBeGreaterThan(dots - 20);
    vi.advanceTimersByTime(1_000);
    expect(drawn.maps).toHaveLength(rested);
  });
});
