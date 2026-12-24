import { buildIndex, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { builtinThemes, defaultThemes, sigmaSkin } from "@burn/themes";
import { TooltipProvider } from "@burn/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useMemo, useState } from "react";
import { PROMOTER_LAUNCH, type PromoterName, promoterCase } from "../../../test/promoter-case";
import { createSelectionStore } from "../../store/selection";
import { defaultOperationMapState, OperationMap, type OperationMapState } from "./OperationMap";

/** The launch desk's hub. */
const HUB = "3QzMrcyf5TTH4U9wSvgaq9F379qyFA6eY5utGdju3QKe";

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
/**
 * The promoter case of ADR-044's sketches, all synthetic: one funder pays a promoter and three
 * stages, the stages fund 24 buyers, the public buys in after the post, and the buyers' proceeds
 * meet in one wallet that pays an exchange.
 */
const promoter = promoterCase();
const promoterIndex = buildIndex(promoter.files);
const promoterWallet = (name: PromoterName) => `wallet:solana:${promoter.named[name]}`;

/** A case with no wallets: only its front page. */
let bare: Promise<CaseIndex> | undefined;
const bareIndex = () => {
  bare ??= launchDesk().then((files) =>
    buildIndex(files.filter((file) => file.path === "00_CASE.md")),
  );
  return bare;
};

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
  width?: string;
};

function Demo({
  index,
  error,
  selected = [],
  state,
  cursor,
  height = "36rem",
  width = "100%",
}: DemoProps) {
  const skin = usePageSkin();
  const store = useMemo(() => {
    const created = createSelectionStore();
    created.getState().select(selected);
    created.getState().setCursor(cursor ?? null);
    return created;
  }, [selected, cursor]);
  const [view, setView] = useState<OperationMapState>({ ...defaultOperationMapState, ...state });
  return (
    <div style={{ position: "relative", height, width }}>
      <OperationMap
        index={index}
        error={error ?? null}
        skin={skin}
        store={store}
        state={view}
        onStateChange={setView}
      />
    </div>
  );
}

const COLLECTOR = [promoterWallet("COLLECTOR")];
/** Every buyer funded, two having bought: the public, the collector and the exit are still to come. */
const FUNDED = PROMOTER_LAUNCH + 600_500;

/** The canvas has its panel's size, and not the 300px a canvas starts with. */
const sized = (canvas: HTMLCanvasElement | null) =>
  canvas !== null &&
  canvas.clientWidth > 0 &&
  Math.abs(canvas.width - canvas.clientWidth * window.devicePixelRatio) <= 2;

const meta = {
  title: "Viz/Views/OperationMap",
  component: Demo,
  tags: ["snapshot"],
  decorators: [
    (Story) => (
      <TooltipProvider>
        <Story />
      </TooltipProvider>
    ),
  ],
  args: { index: null },
  render: (args) => <Demo {...args} index={promoterIndex} />,
  // The canvas is ready once it has a size and the label font is in.
  play: async ({ canvasElement }) => {
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      const root = canvasElement.querySelector<HTMLElement>('[data-testid="operation-map"]');
      if (root && root.getAttribute("aria-busy") !== "true" && sized(root.querySelector("canvas")))
        break;
      if (root && root.dataset.state !== "default") break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  },
} satisfies Meta<typeof Demo>;

export default meta;

type Story = StoryObj<typeof meta>;

/** The whole case at a glance: who paid whom, left to right, and what each wallet did. */
export const Default: Story = {};

/** The collector picked out: where its money came from and where it went, by the dates. */
export const Trail: Story = {
  args: { selected: COLLECTOR },
  // The dots run along the trail for four seconds, then rest.
  play: async (context) => {
    await meta.play(context as never);
    await new Promise((resolve) => setTimeout(resolve, 4_300));
  },
};

/** The clock when the buyers have been funded and the post is still to come. */
export const Replay: Story = { args: { cursor: FUNDED } };

const reportedIndex = buildIndex(promoterCase(true).files);
/** What follows the trades names no transaction: fainter and in dashes, and counted (BW-07-23). */
export const Reported: Story = { render: (args) => <Demo {...args} index={reportedIndex} /> };

/** The same in a small panel, where the links are ribbons. */
export const ReportedBundled: Story = {
  render: (args) => <Demo {...args} index={reportedIndex} height="18rem" width="30rem" />,
};

/** A small panel: each crowd is one capsule and its links one ribbon. */
export const Bundled: Story = { args: { height: "18rem", width: "30rem" } };

/** The launch desk's hub and its first sixty transfers, with the fee payers' layer on. */
export const Layers: Story = {
  args: { state: { layers: { ...defaultOperationMapState.layers, payer: true } } },
  loaders: [async () => ({ desk: await sampleIndex() })],
  render: (args, { loaded }) => <Demo {...args} index={(loaded.desk as CaseIndex) ?? null} />,
};

/** The case is still loading. */
export const Loading: Story = {
  render: (args) => <Demo {...args} index={null} />,
};

/** A case with no wallets yet. */
export const Empty: Story = {
  loaders: [async () => ({ bare: await bareIndex() })],
  render: (args, { loaded }) => <Demo {...args} index={(loaded.bare as CaseIndex) ?? null} />,
};

/** The case couldn't be read. */
export const ErrorState: Story = {
  name: "Error",
  args: { error: "data/derived/transfers.csv: row 12 has 7 cells, not 8" },
};

/** Default, loading, empty and error, side by side. */
export const AllStates: Story = {
  loaders: [async () => ({ bare: await bareIndex() })],
  render: (_args, { loaded }) => {
    const index = promoterIndex;
    return (
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-2)" }}>
        <Demo index={index} height="22rem" />
        <Demo index={null} height="22rem" />
        <Demo index={(loaded.bare as CaseIndex) ?? null} height="22rem" />
        <Demo index={index} error="the index failed" height="22rem" />
      </div>
    );
  },
};
