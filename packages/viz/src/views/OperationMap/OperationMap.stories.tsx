import { buildIndex, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { builtinThemes, defaultThemes, sigmaSkin } from "@burn/themes";
import { TooltipProvider } from "@burn/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useMemo, useState } from "react";
import { createLayoutClient, type LayoutWorker } from "../../layout/layout";
import { computeLayout, type LayoutReply } from "../../layout/layout.worker";
import { createSelectionStore } from "../../store/selection";
import { defaultOperationMapState, OperationMap, type OperationMapState } from "./OperationMap";

/** The launch desk's hub. */
const HUB = "3QzMrcyf5TTH4U9wSvgaq9F379qyFA6eY5utGdju3QKe";
const HUB_ID = `wallet:solana:${HUB}`;

/**
 * A readable slice of the launch-desk fixture, built once for every story: the first 60 transfers
 * that touch the hub, with the notes that name their wallets. The whole desk (1,826 wallets and
 * 99k flows) is the perf harness's (BW-06-16).
 */
/** The desk is generated once, for both cases the stories use. */
let desk: ReturnType<typeof generateLaunchDesk> | undefined;
const launchDesk = () => {
  desk ??= generateLaunchDesk(1);
  return desk;
};
let sample: Promise<CaseIndex> | undefined;
const sampleIndex = () => {
  sample ??= launchDesk().then((files) => {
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
    return buildIndex([{ ...transfers, content: `${[header, ...picked].join("\n")}\n` }, ...notes]);
  });
  return sample;
};
/** A case with no wallets: only its front page. */
let bare: Promise<CaseIndex> | undefined;
const bareIndex = () => {
  bare ??= launchDesk().then((files) =>
    buildIndex(files.filter((file) => file.path === "00_CASE.md")),
  );
  return bare;
};

/**
 * The layout runs in the page here, from the worker's own code. A module worker's imports are
 * found after Vite's first scan, and the reload that follows would cut a test run short.
 */
function inPageWorker(): LayoutWorker {
  const listeners: ((event: { data: LayoutReply }) => void)[] = [];
  return {
    postMessage: (request) =>
      setTimeout(() => {
        const reply = computeLayout(request);
        for (const listener of listeners) listener({ data: reply });
      }, 0),
    addEventListener: (_type, listener) => listeners.push(listener),
    terminate: () => {
      listeners.length = 0;
    },
  };
}

/** The skin of the theme on the page. */
function pageSkin() {
  const id = document.documentElement.dataset.theme;
  const theme =
    builtinThemes.find((each) => each.id === id) ??
    builtinThemes.find((each) => each.id === defaultThemes.dark);
  if (!theme) throw new Error("no built-in theme");
  return sigmaSkin(theme);
}

/** The page's skin, following the workshop's theme switch, as the app's ThemeProvider does. */
function usePageSkin() {
  const [skin, setSkin] = useState(pageSkin);
  useEffect(() => {
    const watch = new MutationObserver(() => setSkin(pageSkin()));
    watch.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    return () => watch.disconnect();
  }, []);
  return skin;
}

type DemoProps = {
  index: CaseIndex | null;
  error?: string;
  selected?: readonly string[];
  state?: Partial<OperationMapState>;
  /** The shared clock (BW-06-20); the whole case when absent. */
  cursor?: number;
  height?: string;
};

function Demo({ index, error, selected = [], state, cursor, height = "36rem" }: DemoProps) {
  const skin = usePageSkin();
  const store = useMemo(() => {
    const created = createSelectionStore();
    created.getState().select(selected);
    created.getState().setCursor(cursor ?? null);
    return created;
  }, [selected, cursor]);
  const [view, setView] = useState<OperationMapState>({ ...defaultOperationMapState, ...state });
  const layout = useMemo(() => createLayoutClient(inPageWorker), []);
  useEffect(() => () => layout.dispose(), [layout]);
  return (
    <div style={{ position: "relative", height }}>
      <OperationMap
        index={index}
        error={error ?? null}
        skin={skin}
        store={store}
        layout={layout}
        state={view}
        onStateChange={setView}
      />
    </div>
  );
}

/** Two hours into the slice: the early flows drawn, the rest waiting as ghosts in their places. */
const MIDWAY = Date.parse("2026-06-01T03:00:00Z");

const meta = {
  title: "Viz/Views/OperationMap",
  component: Demo,
  tags: ["snapshot"],
  loaders: [async () => ({ index: await sampleIndex(), bare: await bareIndex() })],
  decorators: [
    (Story) => (
      <TooltipProvider>
        <Story />
      </TooltipProvider>
    ),
  ],
  args: { index: null },
  render: (args, { loaded }) => <Demo {...args} index={(loaded.index as CaseIndex) ?? null} />,
  // The canvas is ready once the layout has placed the wallets and sigma has drawn them.
  play: async ({ canvasElement }) => {
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      const root = canvasElement.querySelector<HTMLElement>('[data-testid="operation-map"]');
      if (
        root &&
        root.getAttribute("aria-busy") !== "true" &&
        root.querySelectorAll("canvas").length > 1
      )
        break;
      if (root && root.dataset.state !== "default") break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  },
} satisfies Meta<typeof Demo>;

export default meta;

type Story = StoryObj<typeof meta>;

/** The hub's first sixty transfers: funds with their direction, and the wallets that paid the fees. */
export const Default: Story = {};

/** The clock part-way through: what has happened is drawn, what hasn't waits in place. */
export const Replay: Story = { args: { cursor: MIDWAY } };

/** The fee payers' layer hidden: their links go, every wallet stays where it was. */
export const Layers: Story = {
  args: { state: { layers: { ...defaultOperationMapState.layers, payer: false } } },
};

/** The case is still loading. */
export const Loading: Story = {
  render: (args) => <Demo {...args} index={null} />,
};

/** A case with no wallets yet. */
export const Empty: Story = {
  render: (args, { loaded }) => <Demo {...args} index={(loaded.bare as CaseIndex) ?? null} />,
};

/** The case couldn't be read. */
export const ErrorState: Story = {
  name: "Error",
  args: { error: "data/derived/transfers.csv: row 12 has 7 cells, not 8" },
};

/** Default, loading, empty and error, side by side. */
export const AllStates: Story = {
  render: (_args, { loaded }) => {
    const index = (loaded.index as CaseIndex) ?? null;
    return (
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-2)" }}>
        <Demo index={index} selected={[HUB_ID]} height="22rem" />
        <Demo index={null} height="22rem" />
        <Demo index={(loaded.bare as CaseIndex) ?? null} height="22rem" />
        <Demo index={index} error="the index failed" height="22rem" />
      </div>
    );
  },
};
