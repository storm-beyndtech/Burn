import { AgentRun, buildIndex, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { TooltipProvider } from "@burn/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { promoterCase } from "../../../test/promoter-case";
import { projectTimeline } from "../../projections/timeline";
import { createSelectionStore } from "../../store/selection";
import { TimelineView } from "./TimelineView";

/**
 * A readable slice of the launch-desk fixture, built once for every story: every 200th transfer,
 * the transfers of the desk's transaction notes (which place its observations), those notes, and
 * the first three agent runs. The whole desk is the perf harness's (BW-06-16).
 */
interface Slice {
  index: CaseIndex;
  bare: CaseIndex;
  runs: AgentRun[];
}
let slice: Promise<Slice> | undefined;
const loadSlice = () => {
  slice ??= generateLaunchDesk(1).then((files) => {
    const transfers = files.find((file) => file.path === "data/derived/transfers.csv");
    if (!transfers) throw new Error("the launch desk has no transfers");
    const notes = files.filter(
      (file) =>
        file.path === "00_CASE.md" ||
        file.path.startsWith("entities/transactions/") ||
        file.path.startsWith("observations/"),
    );
    const signatures = notes.flatMap(
      (file) => /^signature: "?([1-9A-HJ-NP-Za-km-z]+)"?$/m.exec(file.content)?.[1] ?? [],
    );
    const [header, ...rows] = transfers.content.trim().split("\n");
    const picked = rows.filter(
      (row, at) => at % 200 === 0 || signatures.some((signature) => row.startsWith(signature)),
    );
    const jsonl = files.find((file) => file.path === "agent-runs.jsonl")?.content ?? "";
    return {
      index: buildIndex([
        { ...transfers, content: `${[header, ...picked].join("\n")}\n` },
        ...notes,
      ]),
      bare: buildIndex(files.filter((file) => file.path === "00_CASE.md")),
      runs: jsonl
        .trim()
        .split("\n")
        .slice(0, 3)
        .map((line) => AgentRun.parse(JSON.parse(line))),
    };
  });
  return slice;
};

/** The first observation the slice places, on 12 August. */
const OBSERVATION = "observation:OBS-031";
const JULY = Date.parse("2026-07-01T00:00:00Z");
const AUGUST = Date.parse("2026-08-20T00:00:00Z");
const SEPTEMBER = Date.parse("2026-09-15T00:00:00Z");

type DemoProps = {
  index: CaseIndex | null;
  runs?: readonly AgentRun[];
  error?: string;
  selected?: readonly string[];
  /** The shared clock (BW-06-20); the end of the case when absent. */
  cursor?: number;
  window?: readonly [number, number];
  height?: string;
};

function Demo({ index, runs, error, selected = [], cursor, window, height = "12rem" }: DemoProps) {
  const store = useMemo(() => {
    const created = createSelectionStore();
    created.getState().select(selected);
    created.getState().setCursor(cursor ?? null);
    created.getState().setTimeWindow(window ?? null);
    return created;
  }, [selected, cursor, window]);
  return (
    <div style={{ position: "relative", height }}>
      <TimelineView
        index={index}
        error={error ?? null}
        store={store}
        {...(runs !== undefined && { runs })}
      />
    </div>
  );
}

const meta = {
  title: "Viz/Views/TimelineView",
  component: Demo,
  tags: ["snapshot"],
  loaders: [async () => ({ slice: await loadSlice() })],
  decorators: [
    (Story) => (
      <TooltipProvider>
        <Story />
      </TooltipProvider>
    ),
  ],
  args: { index: null },
  render: (args, { loaded }) => {
    const { index, runs } = loaded.slice as Slice;
    return <Demo {...args} index={index} runs={runs} />;
  },
} satisfies Meta<typeof Demo>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Five months of transfers as a density, the placed observations, and three agent runs. */
export const Default: Story = {};

/** As it opens under the main views: a strip to move the clock by (BW-06-39). */
export const Strip: Story = { args: { height: "5.25rem" } };

/** Expanded: a line for each of the busiest wallets, in the order they appear (BW-06-55). */
export const Expanded: Story = { args: { height: "26rem" } };

/** The same, with the case's first wallet picked: only its bars take the colours of money. */
export const Picked: Story = {
  args: { height: "26rem" },
  render: (args, { loaded }) => {
    const { index, runs } = loaded.slice as Slice;
    const [first] = projectTimeline(index).current.events;
    const wallet = first?.nodes.find((id) => id.startsWith("wallet:"));
    return <Demo {...args} index={index} runs={runs} selected={wallet ? [wallet] : []} />;
  },
};

/** The shared clock on 20 August, with the first observation picked: the head in the ember, the marker picked out. */
export const Clock: Story = { args: { cursor: AUGUST, selected: [OBSERVATION] } };

/** A brushed window from July to mid-September, named in the chip above the chart. */
export const Window: Story = { args: { window: [JULY, SEPTEMBER] } };

/** Bursts of seconds between a wait of two days and one of hours: the waits fold (BW-06-26). */
export const Waits: Story = {
  render: (args) => <Demo {...args} index={buildIndex(promoterCase().files)} runs={[]} />,
};

/** The last transfers name no transaction: fainter in the density and in the lanes (BW-07-23). */
export const Reported: Story = {
  args: { height: "26rem" },
  render: (args) => <Demo {...args} index={buildIndex(promoterCase(true).files)} runs={[]} />,
};

/** The case is still loading. */
export const Loading: Story = {
  render: (args) => <Demo {...args} index={null} />,
};

/** A case with no dated events yet. */
export const Empty: Story = {
  render: (args, { loaded }) => <Demo {...args} index={(loaded.slice as Slice).bare} />,
};

/** The case couldn't be read. */
export const ErrorState: Story = {
  name: "Error",
  args: { error: "data/derived/transfers.csv: row 12 has 7 cells, not 8" },
};

/** Default, loading, empty and error, stacked. */
export const AllStates: Story = {
  render: (_args, { loaded }) => {
    const { index, bare, runs } = loaded.slice as Slice;
    return (
      <div style={{ display: "grid", gap: "var(--space-2)" }}>
        <Demo index={index} runs={runs} height="10rem" />
        <Demo index={null} height="6rem" />
        <Demo index={bare} height="6rem" />
        <Demo index={index} error="the index failed" height="6rem" />
      </div>
    );
  },
};
