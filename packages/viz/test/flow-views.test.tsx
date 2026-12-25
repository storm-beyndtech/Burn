// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { buildIndex } from "@burn/case-model";
import { builtinThemes, type SigmaSkin, sigmaSkin } from "@burn/themes";
import { TooltipProvider } from "@burn/ui";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { jobsOf } from "../src/projections/jobs";
import { projectOperation } from "../src/projections/operation";
import { projectTimeline } from "../src/projections/timeline";
import { createSelectionStore } from "../src/store/selection";
import { OperationMap, stagedPlaces } from "../src/views/OperationMap/OperationMap";
import { TimelineView } from "../src/views/TimelineView/TimelineView";
import {
  DAI_OUT,
  DEX,
  ETH_OUT,
  FAKE,
  FIRST,
  flowIndex,
  SECOND,
  SOURCE,
  UNKNOWN,
  wallet,
} from "./flow-case";
import { type Frame, givePanels } from "./map-canvas";
import { promoterCase } from "./promoter-case";

// What the three views make of an imported flow (ADR-046). The map never starts sigma, which wants
// a WebGL jsdom lacks.
vi.mock("sigma", () => ({ default: class {} }));
vi.mock("sigma/rendering", () => ({}));
const frames = vi.hoisted(() => [] as Frame[]);
vi.mock("../src/views/OperationMap/renderer", async (original) => {
  const { recordFrames } = await import("./map-canvas");
  return recordFrames(await original<object>(), frames);
});
beforeAll(givePanels);
afterEach(() => {
  cleanup();
  frames.length = 0;
});

const index = flowIndex();
const skin = sigmaSkin(builtinThemes[0] as (typeof builtinThemes)[number]) as SigmaSkin;
const at = (time: string) => Date.parse(`2026-12-${time}Z`);
const mapOf = async (store = createSelectionStore()) => {
  render(
    <TooltipProvider>
      <OperationMap index={index} skin={skin} store={store} />
    </TooltipProvider>,
  );
  await waitFor(() => expect(frames.length).toBeGreaterThan(0));
  return { frame: frames.at(-1) as Frame, store };
};

describe("the case map of an imported flow", () => {
  it("stands each wallet in the column the case gives, left to right", () => {
    const places = stagedPlaces(index);
    const x = (address: string, chain?: string) => places?.[wallet(address, chain)]?.x as number;
    expect(x(SOURCE)).toBe(x(UNKNOWN, "base"));
    expect(x(FIRST)).toBeGreaterThan(x(SOURCE));
    // One address on two chains is two wallets in one column.
    expect(x(FIRST)).toBe(x(FIRST, "base"));
    expect(x(SECOND)).toBe(x(FIRST));
    expect(x(DEX)).toBeGreaterThan(x(FIRST));
    expect(x(ETH_OUT)).toBeGreaterThan(x(DEX));
    expect(x(DAI_OUT)).toBe(x(ETH_OUT));
  });

  it("stands a lookalike under the map, clear of the money", () => {
    const places = stagedPlaces(index) ?? {};
    const { [wallet(FAKE)]: fake, ...rest } = places;
    expect(fake?.y).toBeGreaterThan(Math.max(...Object.values(rest).map(({ y }) => y)));
  });

  it("has no stages of its own for a case that gives none", () => {
    expect(stagedPlaces(buildIndex(promoterCase().files))).toBeNull();
  });

  it("names the columns by the parts in them, and shows dust as a layer apart", async () => {
    const { frame } = await mapOf();
    expect(frame.scene.columns.map(({ name }) => name)).toEqual([
      "Labelled Coinbase, Unlabelled source",
      "Cluster wallet",
      "CoW Protocol",
      "DAI destination, ETH destination",
    ]);
    const dust = frame.scene.edges.filter(({ layer }) => layer === "dust");
    expect(dust.map(({ from, to }) => [from, to])).toEqual([
      [wallet(FAKE), wallet(FIRST)],
      [wallet(FAKE), wallet(SECOND)],
    ]);
    // Only money is counted as money: the ten transfers but the two of dust.
    expect(frame.scene.funds).toBe(8);
    expect(frame.state.layers.dust).toBe(true);
    fireEvent.keyDown(screen.getByTestId("operation-stage"), { key: "5" });
    await waitFor(() => expect((frames.at(-1) as Frame).state.layers.dust).toBe(false));
  });

  it("plays inside the shared time window, from its start", async () => {
    const store = createSelectionStore();
    const from = at("02T00:00:00");
    store.getState().setTimeWindow([from, at("02T00:30:00")]);
    await mapOf(store);
    fireEvent.click(screen.getByRole("button", { name: "Play replay" }));
    await waitFor(() => expect(store.getState().cursor).toBeGreaterThan(from));
    // Not from the transfer a day before the window.
    expect(store.getState().cursor).toBeLessThanOrEqual(at("02T00:30:00"));
    fireEvent.click(screen.getByRole("button", { name: "Pause replay" }));
  });
});

describe("a wallet with nothing but dust", () => {
  it("has no job, and the rule says why", () => {
    const { flows } = projectOperation(index).current;
    const links = [...flows.values()].map(({ from, to, time, dust }) => ({
      from,
      to,
      first: time,
      dust: dust === true,
    }));
    const jobs = jobsOf([wallet(FAKE), wallet(SECOND)], links);
    expect(jobs.get(wallet(FAKE))).toEqual({
      kind: "unknown",
      rule: "Only dust on record, no money",
    });
  });
});

describe("the timeline of an imported flow", () => {
  it("keeps what was said apart from what was observed", () => {
    const { events } = projectTimeline(index).current;
    const of = (kind: string) => events.filter((event) => event.kind === kind);
    expect(of("observation").map(({ time }) => time)).toEqual([
      at("02T00:00:00"),
      at("02T00:30:00"),
    ]);
    expect(of("statement").map(({ time }) => time)).toEqual([at("02T00:35:00")]);
    expect(of("transfer").filter(({ dust }) => dust)).toHaveLength(2);
  });

  it("gives statements a lane of their own, and says who said it", async () => {
    render(
      <TooltipProvider>
        <TimelineView index={index} store={createSelectionStore()} />
      </TooltipProvider>,
    );
    expect(screen.getAllByTestId("timeline-marker")).toHaveLength(2);
    expect(screen.getByText(/10 transfers · 2 observations · 1 statement · 2 dust/)).toBeVisible();
    fireEvent.focus(screen.getByTestId("timeline-statement"));
    expect(await screen.findByText("Public statement")).toBeInTheDocument();
    expect(screen.getByText("A tracker")).toBeInTheDocument();
  });
});
