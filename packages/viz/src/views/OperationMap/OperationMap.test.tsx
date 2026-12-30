// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { buildIndex, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { builtinThemes, type SigmaSkin, sigmaSkin } from "@burn/themes";
import { TooltipProvider } from "@burn/ui";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  clickAt,
  dragBy,
  type Frame,
  givePanels,
  leave,
  onScreen,
  PANEL,
  pointAt,
} from "../../../test/map-canvas";
import { PROMOTER_LAUNCH, type PromoterName, promoterCase } from "../../../test/promoter-case";
import { createSelectionStore } from "../../store/selection";
import { defaultOperationMapState, OperationMap, type OperationMapState } from "./OperationMap";

// The stage the graph uses comes with sigma, which wants a WebGL jsdom lacks; the map never starts it.
vi.mock("sigma", () => ({ default: class {} }));
vi.mock("sigma/rendering", () => ({}));
const frames = vi.hoisted(() => [] as Frame[]);
vi.mock("./renderer", async (original) => {
  const { recordFrames } = await import("../../../test/map-canvas");
  return recordFrames(await original<object>(), frames);
});

const HUB = "3QzMrcyf5TTH4U9wSvgaq9F379qyFA6eY5utGdju3QKe";
const HUB_ID = `wallet:solana:${HUB}`;
/** Opens the key and the counts, or closes them. */
const openKey = () => fireEvent.click(screen.getByRole("button", { name: "Key and counts" }));

/** Three hours into the sample: some flows have happened, some haven't. */
const MIDWAY = Date.parse("2026-06-01T03:00:00Z");

let index: CaseIndex;
let bare: CaseIndex;
const promoter = promoterCase();
const promoterIndex = buildIndex(promoter.files);
const wallet = (name: PromoterName) => `wallet:solana:${promoter.named[name]}`;
const skins = builtinThemes.map(sigmaSkin);
const skin = skins[0] as SigmaSkin;

beforeAll(async () => {
  // The launch desk's hub and its first 60 transfers, with the notes that name the wallets.
  const files = await generateLaunchDesk(1);
  const transfers = files.find((file) => file.path === "data/derived/transfers.csv");
  if (!transfers) throw new Error("the launch desk has no transfers");
  const [header, ...rows] = transfers.content.trim().split("\n");
  const picked = rows.filter((row) => row.includes(HUB)).slice(0, 60);
  const addresses = new Set(
    picked.flatMap((row) => {
      const cells = row.split(",");
      return [cells[3], cells[4], cells[7]];
    }),
  );
  const notes = files.filter((file) => {
    if (!file.path.startsWith("entities/")) return false;
    const address = /^address: "?([1-9A-HJ-NP-Za-km-z]+)"?$/m.exec(file.content)?.[1];
    return address !== undefined && addresses.has(address);
  });
  index = buildIndex([{ ...transfers, content: `${[header, ...picked].join("\n")}\n` }, ...notes]);
  bare = buildIndex(files.filter((file) => file.path === "00_CASE.md"));
  givePanels();
});

afterEach(() => {
  cleanup();
  frames.length = 0;
});

type Props = Parameters<typeof OperationMap>[0];
/** `harness` keeps the state as an owner would; `fixed` never changes it; `own` gives none. */
type Holder = "harness" | "fixed" | "own";

type HarnessProps = {
  base: Omit<Props, "state" | "onStateChange">;
  given: OperationMapState | undefined;
  onStateChange: Props["onStateChange"];
  holder: Holder;
};

function Harness({ base, given, onStateChange, holder }: HarnessProps) {
  const [state, setState] = useState<OperationMapState>(given ?? defaultOperationMapState);
  let view: ReactNode;
  if (holder === "own") view = <OperationMap {...base} />;
  else if (holder === "fixed")
    view = (
      <OperationMap
        {...base}
        state={given ?? defaultOperationMapState}
        {...(onStateChange && { onStateChange })}
      />
    );
  else
    view = (
      <OperationMap
        {...base}
        state={state}
        onStateChange={(next) => {
          setState(next);
          onStateChange?.(next);
        }}
      />
    );
  return <TooltipProvider>{view}</TooltipProvider>;
}

function setup(
  props: Partial<Props> = {},
  selected: string[] = [],
  holder: Holder = "harness",
  cursor: number | null = null,
) {
  const store = createSelectionStore();
  store.getState().select(selected);
  store.getState().setCursor(cursor);
  const element = (extra: Partial<Props>) => {
    const { state: given, onStateChange, ...rest } = { ...props, ...extra };
    return (
      <Harness
        base={{ index, skin, store, ...rest }}
        given={given}
        onStateChange={onStateChange}
        holder={holder}
      />
    );
  };
  const rendered = render(element({}));
  const rerender = (next: Partial<Props>) => rendered.rerender(element(next));
  return { store, rerender };
}

/** The last state a spy was given. */
function lastState(spy: ReturnType<typeof vi.fn>): OperationMapState {
  const state = spy.mock.lastCall?.[0];
  if (!state) throw new Error("no state reported");
  return state as OperationMapState;
}

/** The map's last frame, once one has been drawn. */
const drawn = async () => {
  await waitFor(() => expect(frames.length).toBeGreaterThan(0));
  return frames.at(-1) as Frame;
};
/** The frame a change asks for. */
const frameAfter = async (change: () => void) => {
  const count = frames.length;
  act(change);
  await waitFor(() => expect(frames.length).toBeGreaterThan(count));
  return frames.at(-1) as Frame;
};
const stage = () => screen.getByTestId("operation-stage");
const key = (name: string) => void fireEvent.keyDown(stage(), { key: name });
const spoken = () => screen.getByTestId("operation-map").querySelector("[aria-live]")?.textContent;

describe("OperationMap", () => {
  describe("index", () => {
    it("shows the loading state while the case loads", () => {
      setup({ index: null });
      const view = screen.getByTestId("operation-map");
      expect(view).toHaveAttribute("data-state", "loading");
      expect(view).toHaveAttribute("aria-busy", "true");
      expect(screen.getByText("Loading the case…")).toBeInTheDocument();
    });

    it("draws every wallet and link, and says how many", async () => {
      setup();
      const { scene, state } = await drawn();
      expect(scene.node.has(HUB_ID)).toBe(true);
      expect(new Set(scene.edges.map((edge) => edge.layer))).toEqual(new Set(["funds", "payer"]));
      expect(state.selected.size).toBe(0);
      expect(screen.getByRole("application")).toHaveAccessibleName(
        expect.stringMatching(/^Operation map: 44 wallets, \d+ links\./),
      );
      // A funds link sums every flow between two wallets in one asset.
      expect(scene.edge.size).toBe(scene.edges.length);
    });

    it("fits the case to its panel when it opens", async () => {
      setup({ index: promoterIndex });
      const frame = await drawn();
      for (const { id } of frame.scene.nodes) {
        const { x, y } = onScreen(frame, id);
        expect(x > 0 && x < PANEL.width && y > 0 && y < PANEL.height).toBe(true);
      }
    });

    it("shows the empty state for a case with no wallets", () => {
      setup({ index: bare });
      expect(screen.getByTestId("operation-map")).toHaveAttribute("data-state", "empty");
      expect(screen.getByText("This case has no wallets yet.")).toBeInTheDocument();
    });
  });

  describe("error", () => {
    it("shows why the case couldn't be read, instead of the map", () => {
      setup({ error: "bad front matter" });
      expect(screen.getByRole("alert")).toHaveTextContent(
        "The case couldn't be read: bad front matter",
      );
      expect(screen.getByTestId("operation-map")).toHaveAttribute("data-state", "error");
      expect(screen.getByTestId("operation-stage")).not.toBeVisible();
    });
  });

  describe("skin", () => {
    it("a new skin is one redraw of the same scene", async () => {
      const { rerender } = setup();
      const { scene } = await drawn();
      const next = await frameAfter(() => rerender({ skin: skins[2] as SigmaSkin }));
      expect(next.skin).toBe(skins[2]);
      expect(next.scene).toBe(scene);
    });

    it("names the jobs and the layers on show in the key, once it is opened", async () => {
      setup({ index: promoterIndex });
      expect(screen.queryByTestId("legend")).not.toBeInTheDocument();
      openKey();
      const token = (label: string) =>
        screen
          .getByText(label)
          .closest("li")
          ?.querySelector('[data-testid="swatch"]')
          ?.getAttribute("data-token");
      expect(token("Collects")).toBe("jobCollects");
      expect(token("Money in")).toBe("jobMoneyIn");
      expect(screen.queryByText("Paid the fee")).not.toBeInTheDocument();
      cleanup();
      setup();
      openKey();
      act(() => key("2"));
      expect(token("Paid the fee")).toBe("rolePayer");
    });

    it("marks the links no signature backs, names them in the key and counts the transfers", async () => {
      const reported = buildIndex(promoterCase(true).files);
      setup({ index: reported });
      const { scene } = await drawn();
      const tiers = scene.edges.map(({ tier }) => tier);
      // The buyers' payments to the collector and its cash out.
      expect(tiers.filter((tier) => tier === "reported")).toHaveLength(25);
      expect(tiers.filter((tier) => tier === "observed")).toHaveLength(92);
      expect(screen.getByText(/25 transfers reported, no signature/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Key and counts" }));
      expect(screen.getByText("Reported, no signature")).toBeInTheDocument();
      cleanup();
      setup({ index: promoterIndex });
      expect(screen.queryByText(/no signature/)).not.toBeInTheDocument();
    });

    it("takes a link as observed when any of its transfers names its transaction", async () => {
      const { FUNDER, POOL } = promoter.named;
      const rows = ["", "5".repeat(87), ""].map((tx) => `${tx},${FUNDER},${POOL},5`);
      const content = `signature,from_address,to_address,lamports\n${rows.join("\n")}\n`;
      setup({ index: buildIndex([{ path: "transfers.csv", content }]) });
      const { scene } = await drawn();
      expect(scene.edges.map(({ tier }) => tier)).toEqual(["observed"]);
      expect(screen.getByText(/2 transfers reported, no signature/)).toBeInTheDocument();
    });
  });

  describe("state and onStateChange", () => {
    it("a layer toggle reports the change and follows the state it's given", () => {
      const onStateChange = vi.fn();
      const { rerender } = setup({ onStateChange }, [], "fixed");
      openKey();
      const payers = screen.getByRole("button", { name: /Fee payers/ });
      expect(payers).toHaveAttribute("aria-pressed", "false");
      fireEvent.click(payers);
      expect(lastState(onStateChange).layers.payer).toBe(true);
      // Controlled: nothing changes until the owner passes the new state.
      expect(payers).toHaveAttribute("aria-pressed", "false");
      rerender({
        onStateChange,
        state: {
          ...defaultOperationMapState,
          layers: { ...defaultOperationMapState.layers, payer: true },
        },
      });
      expect(payers).toHaveAttribute("aria-pressed", "true");
    });

    it("keeps its own state when none is given", () => {
      setup({}, [], "own");
      openKey();
      const funds = screen.getByRole("button", { name: /Funds/ });
      fireEvent.click(funds);
      expect(funds).toHaveAttribute("aria-pressed", "false");
    });

    it("offers only the layers the case has links in, and none when there is one", () => {
      setup();
      // Nothing about them stands on the drawing: they are in the key.
      expect(screen.queryByRole("button", { name: /Fee payers/ })).not.toBeInTheDocument();
      openKey();
      expect(screen.getByRole("button", { name: /^2\s*Fee payers/ })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Signers|Co-signers/ })).not.toBeInTheDocument();
      cleanup();
      setup({ index: promoterIndex });
      openKey();
      expect(screen.queryByRole("button", { name: /Funds/ })).not.toBeInTheDocument();
    });

    it("a layer comes and goes, and every wallet keeps its place", async () => {
      setup();
      const { scene } = await drawn();
      const on = await frameAfter(() => key("2"));
      expect(on.state.layers.payer).toBe(true);
      expect(on.scene).toBe(scene);
      const off = await frameAfter(() => key("1"));
      expect(off.state.layers.funds).toBe(false);
      expect(off.scene).toBe(scene);
    });
  });

  describe("the clock", () => {
    it("draws to the shared clock, and counts the flows it has reached", async () => {
      setup({}, [], "harness", MIDWAY);
      expect((await drawn()).state.cursor).toBe(MIDWAY);
      openKey();
      expect(screen.getByText(/of 60 flows by the cursor/)).toBeInTheDocument();
    });

    it("says how many links have no date, since the clock can't hide them", async () => {
      const [table, ...notes] = promoter.files;
      const [header, first = "", ...rest] = (table?.content ?? "").trimEnd().split("\n");
      const cells = first.split(",");
      cells[1] = "";
      const content = `${[header, cells.join(","), ...rest].join("\n")}\n`;
      setup({ index: buildIndex([{ path: table?.path ?? "", content }, ...notes]) });
      await drawn();
      expect(screen.getByText(/^1 with no date, always shown$/)).toBeInTheDocument();
    });

    it("shows no clock, and no time, for a case with nothing dated", async () => {
      const [table, ...notes] = promoter.files;
      const [header, ...rows] = (table?.content ?? "").trimEnd().split("\n");
      const undated = rows.map((row) =>
        row
          .split(",")
          .map((cell, at) => (at === 1 ? "" : cell))
          .join(","),
      );
      const content = `${[header, ...undated].join("\n")}\n`;
      setup({ index: buildIndex([{ path: table?.path ?? "", content }, ...notes]) });
      await drawn();
      expect(screen.queryByRole("slider", { name: "Case clock" })).toBeNull();
      expect(screen.queryByText(/UTC/)).toBeNull();
      expect(screen.getByRole("button", { name: "Fit to view" })).toBeInTheDocument();
    });

    it("a step moves the shared clock forward, and keeps no clock in the view's state", async () => {
      const onStateChange = vi.fn();
      const { store } = setup({ onStateChange }, [], "harness", MIDWAY);
      await drawn();
      fireEvent.click(screen.getByRole("button", { name: "Step forward" }));
      expect(store.getState().cursor).toBeGreaterThan(MIDWAY);
      expect(Object.keys(lastState(onStateChange)).sort()).toEqual(["layers", "positions"]);
    });

    it("follows the shared clock when another view moves it", async () => {
      const { store } = setup();
      const { scene } = await drawn();
      const next = await frameAfter(() => store.getState().setCursor(MIDWAY));
      expect(next.state.cursor).toBe(MIDWAY);
      expect(next.scene).toBe(scene);
      expect(screen.getByRole("slider", { name: "Case clock" })).toHaveAttribute(
        "aria-valuenow",
        String(MIDWAY),
      );
    });

    it("a forward move from another view sends calm dots; a move back sends none", async () => {
      const { store } = setup({}, [], "harness", MIDWAY);
      await drawn();
      const back = await frameAfter(() => store.getState().setCursor(MIDWAY - 3_600_000));
      expect(back.state.sparks).toEqual([]);
      const { scene, state } = await frameAfter(() =>
        store.getState().setCursor(MIDWAY + 3_600_000),
      );
      expect(state.sparks.length).toBeGreaterThan(0);
      for (const spark of state.sparks) {
        expect(spark).toMatchObject({ kind: "edge", flame: false });
        expect(scene.edge.get(spark.id)?.layer).toBe("funds");
      }
    });

    it("Play runs the shared clock forward on its own, and its comets burn", async () => {
      const { store } = setup({ index: promoterIndex }, [], "harness", PROMOTER_LAUNCH + 89_000);
      await drawn();
      fireEvent.click(screen.getByRole("button", { name: "Play replay" }));
      expect(screen.getByRole("button", { name: "Pause replay" })).toBeInTheDocument();
      await waitFor(() => {
        const sparks = frames.flatMap(({ state }) => state.sparks);
        expect(sparks.some(({ kind, flame }) => kind === "edge" && flame)).toBe(true);
        // Money reached a buyer for the first time.
        expect(sparks.some(({ kind }) => kind === "ring")).toBe(true);
      });
      expect(store.getState().cursor).toBeGreaterThan(PROMOTER_LAUNCH + 89_000);
      fireEvent.click(screen.getByRole("button", { name: "Pause replay" }));
      expect(screen.getByRole("button", { name: "Play replay" })).toBeInTheDocument();
    });

    it("under reduced motion, the links just crossed light up in place of comets", async () => {
      vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce") }));
      try {
        const { store } = setup({}, [], "harness", MIDWAY);
        const { scene, state } = await drawn();
        expect(state.focus?.edges.size).toBeGreaterThan(0);
        // Only links whose flows the cursor has reached.
        for (const id of state.focus?.edges ?? []) {
          expect(scene.edge.get(id)?.first).toBeLessThanOrEqual(MIDWAY);
        }
        const next = await frameAfter(() => store.getState().setCursor(MIDWAY + 3_600_000));
        expect(next.state.sparks).toEqual([]);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it("the shared time window hides links with no flow inside it", async () => {
      const { store } = setup();
      const { scene } = await drawn();
      const { state } = await frameAfter(() =>
        store.getState().setTimeWindow([MIDWAY, MIDWAY + 60_000]),
      );
      const shown = state.window?.edges as ReadonlySet<string>;
      expect(shown.size).toBeLessThan(scene.edges.length);
      for (const edge of scene.edges) {
        if (edge.times.length === 0) continue;
        const inside = edge.times.some((time) => time >= MIDWAY && time <= MIDWAY + 60_000);
        expect(shown.has(edge.id)).toBe(inside);
      }
    });
  });

  describe("store", () => {
    it("a click selects; Shift adds; the empty canvas clears; a drag does neither", async () => {
      const { store } = setup({ index: promoterIndex });
      const frame = await drawn();
      clickAt(stage(), onScreen(frame, wallet("POOL")));
      expect(store.getState().selectedIds).toEqual([wallet("POOL")]);
      clickAt(stage(), onScreen(frame, wallet("COLLECTOR")), { shiftKey: true });
      expect(store.getState().selectedIds).toEqual([wallet("POOL"), wallet("COLLECTOR")]);
      dragBy(stage(), { x: 5, y: 5 }, 60, 40);
      expect(store.getState().selectedIds).toHaveLength(2);
      clickAt(stage(), { x: 5, y: 5 });
      expect(store.getState().selectedIds).toEqual([]);
    });

    it("lights a selected wallet's trail, by the dates, and says how far it runs", async () => {
      setup({ index: promoterIndex }, [wallet("COLLECTOR")]);
      const { state } = await drawn();
      expect(state.focus?.nodes.has(wallet("FUNDER"))).toBe(true);
      expect(state.focus?.nodes.has(wallet("EXCHANGE"))).toBe(true);
      expect(state.focus?.nodes.has(wallet("PROMOTER"))).toBe(false);
      openKey();
      expect(screen.getByText(/traced back to 28 wallets, on to 1 wallet/)).toBeInTheDocument();
    });

    it("keeps its counts in the key, and writes on the map only what the drawing would hide", async () => {
      setup({ index: promoterIndex }, [wallet("COLLECTOR")]);
      await drawn();
      expect(screen.queryByTestId("map-gaps")).not.toBeInTheDocument();
      expect(screen.queryByText(/wallets? · |traced back/)).not.toBeInTheDocument();
      openKey();
      expect(screen.getByTestId("map-about")).toHaveTextContent(/72 wallets · 117 links/);
      openKey();
      expect(screen.queryByTestId("map-about")).not.toBeInTheDocument();
      cleanup();

      setup({ index: buildIndex(promoterCase(true).files) });
      await drawn();
      expect(screen.getByTestId("map-gaps")).toHaveTextContent(
        /^25 transfers reported, no signature$/,
      );
    });

    it("hover goes to the store, and the tooltip gives the job and its rule", async () => {
      const { store } = setup({ index: promoterIndex });
      const frame = await drawn();
      pointAt(stage(), onScreen(frame, wallet("COLLECTOR")));
      expect(store.getState().hoveredId).toBe(wallet("COLLECTOR"));
      const tooltip = screen.getByTestId("viz-tooltip");
      expect(tooltip).toHaveTextContent("COLLECTOR");
      expect(tooltip).toHaveTextContent("JobCollects");
      expect(tooltip).toHaveTextContent("Received from 24 wallets and paid 1");
      leave(stage());
      expect(store.getState().hoveredId).toBeNull();
      expect(screen.queryByTestId("viz-tooltip")).not.toBeInTheDocument();
    });

    it("arrow keys move a cursor between wallets, Enter selects it, Escape clears", async () => {
      const { store } = setup({ index: promoterIndex });
      await drawn();
      act(() => key("ArrowRight"));
      const cursor = store.getState().hoveredId;
      expect(cursor).not.toBeNull();
      expect(spoken()).toMatch(/, wallet, /);
      act(() => key("Enter"));
      expect(store.getState().selectedIds).toEqual([cursor]);
      act(() => key("Escape"));
      expect(store.getState().selectedIds).toEqual([]);
    });
  });

  describe("the camera", () => {
    const settle = async (test: (frame: Frame) => void) =>
      waitFor(() => test(frames.at(-1) as Frame));

    it("a drag pans, and F fits again", async () => {
      setup({ index: promoterIndex });
      const { camera } = (await drawn()).state;
      dragBy(stage(), { x: 5, y: 5 }, 120, 60);
      await settle(({ state }) =>
        expect(state.camera).toEqual({ k: camera.k, x: camera.x + 120, y: camera.y + 60 }),
      );
      act(() => key("f"));
      await settle(({ state }) => expect(state.camera).toEqual(camera));
    });

    it("a drag on a wallet moves it alone, and Re-layout puts it back", async () => {
      setup({ index: promoterIndex });
      const frame = await drawn();
      const { k } = frame.state.camera;
      const id = wallet("POOL");
      const before = new Map(frame.scene.nodes.map((node) => [node.id, { x: node.x, y: node.y }]));
      dragBy(stage(), onScreen(frame, id), 40, -20);
      await settle(({ scene, state }) => {
        expect(state.camera).toEqual(frame.state.camera);
        const from = before.get(id) as { x: number; y: number };
        expect(scene.node.get(id)?.x).toBeCloseTo(from.x + 40 / k, 4);
        expect(scene.node.get(id)?.y).toBeCloseTo(from.y - 20 / k, 4);
        for (const node of scene.nodes) {
          if (node.id !== id) expect({ x: node.x, y: node.y }).toEqual(before.get(node.id));
        }
      });
      fireEvent.click(screen.getByRole("button", { name: "Re-layout" }));
      await settle(({ scene }) => expect(scene.node.get(id)).toMatchObject(before.get(id) ?? {}));
    });

    it("the wheel zooms about the pointer", async () => {
      setup({ index: promoterIndex });
      const frame = await drawn();
      const at = onScreen(frame, wallet("POOL"));
      fireEvent.wheel(stage(), { deltaY: -200, clientX: at.x, clientY: at.y });
      await settle(({ state }) =>
        expect(state.camera.k).toBeCloseTo(frame.state.camera.k * Math.exp(0.36), 4),
      );
      const now = onScreen(frames.at(-1) as Frame, wallet("POOL"));
      expect(now.x).toBeCloseTo(at.x, 0);
      expect(now.y).toBeCloseTo(at.y, 0);
    });

    /** Zoomed out until each crowd is one capsule. */
    const zoomedOut = async () => {
      setup({ index: promoterIndex });
      await drawn();
      for (let press = 0; press < 6; press++) act(() => key("-"));
      await settle(({ state }) => expect(state.camera.k).toBeLessThan(0.25));
      await new Promise((resolve) => setTimeout(resolve, 300));
      return frames.at(-1) as Frame;
    };
    const opened = (id: string) =>
      settle((frame) => {
        expect(frame.state.camera.k).toBeGreaterThanOrEqual(0.399);
        const { x, y } = onScreen(frame, id);
        expect(x > 0 && x < PANEL.width && y > 0 && y < PANEL.height).toBe(true);
      });

    it("a click on a capsule zooms to its wallets", async () => {
      const frame = await zoomedOut();
      const buyer = `wallet:solana:${promoter.buyers[0]}`;
      const { group } = frame.scene.node.get(buyer) as { group: { x: number; y: number } };
      const { camera } = frame.state;
      const at = { x: group.x * camera.k + camera.x, y: group.y * camera.k + camera.y };
      pointAt(stage(), at);
      expect(screen.getByTestId("viz-tooltip")).toHaveTextContent("8 wallets · pass on");
      clickAt(stage(), at);
      await opened(buyer);
    });

    it("the arrows reach a capsule, and Enter opens it", async () => {
      await zoomedOut();
      for (let press = 0; press < 12 && !spoken()?.includes("Enter opens it"); press++) {
        act(() => key(press % 3 === 2 ? "ArrowDown" : "ArrowLeft"));
      }
      expect(spoken()).toMatch(/^\d+ wallets · .*Enter opens it\.$/);
      const group = (await frameAfter(() => {})).state.hoveredGroup;
      act(() => key("Enter"));
      expect(spoken()).toMatch(/^Opened \d+ wallets/);
      const member = frames.at(-1)?.scene.groups.find(({ id }) => id === group)?.nodes[0]?.id;
      await opened(member as string);
    });
  });

  describe("layout", () => {
    it("keeps where the analyst's wallets stood, and Re-layout is what moves them", async () => {
      const kept = { [HUB_ID]: { x: 7_000, y: 700 } };
      const onStateChange = vi.fn();
      setup({ onStateChange, state: { ...defaultOperationMapState, positions: kept } });
      const { scene } = await drawn();
      expect(scene.node.get(HUB_ID)).toMatchObject({ x: 7_000, y: 700 });
      expect(Object.keys(lastState(onStateChange).positions)).toHaveLength(scene.nodes.length);
      const button = screen.getByRole("button", { name: "Re-layout" });
      const next = await frameAfter(() => void fireEvent.click(button));
      expect(next.scene.node.get(HUB_ID)?.x).toBeLessThan(7_000);
      // Everything stands where the layout puts it: there is nothing left to do.
      expect(button).toHaveAttribute("aria-disabled", "true");
    });

    it("draws nothing behind another tab, and the latest when it shows", async () => {
      const { store, rerender } = setup({ hidden: true });
      act(() => store.getState().setCursor(MIDWAY));
      await new Promise((resolve) => setTimeout(resolve, 60));
      expect(frames).toHaveLength(0);
      act(() => rerender({ hidden: false }));
      expect((await drawn()).state.cursor).toBe(MIDWAY);
    });
  });

  describe("className", () => {
    it("lands on the root", () => {
      setup({ className: "panel-fill" });
      expect(screen.getByTestId("operation-map")).toHaveClass("panel-fill");
    });
  });
});
