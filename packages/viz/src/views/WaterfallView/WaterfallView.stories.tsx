import type { AgentRun } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { createSelectionStore } from "../../store/selection";
import { WaterfallView } from "./WaterfallView";

/** The launch desk's made-up agent calls, read once for every story. */
let log: Promise<AgentRun[]> | undefined;
const loadLog = () => {
  log ??= generateLaunchDesk(1).then((files) => {
    const file = files.find(({ path }) => path === "agent-runs.jsonl");
    if (!file) throw new Error("the launch desk has no agent calls");
    return file.content
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as AgentRun);
  });
  return log;
};

type DemoProps = {
  runs: readonly AgentRun[] | null;
  error?: string;
  selected?: readonly string[];
  window?: readonly [number, number];
  height?: string;
};

function Demo({ runs, error, selected = [], window, height = "24rem" }: DemoProps) {
  const store = useMemo(() => {
    const created = createSelectionStore();
    created.getState().select(selected);
    if (window) created.getState().setTimeWindow(window);
    return created;
  }, [selected, window]);
  return (
    <div style={{ position: "relative", height }}>
      <WaterfallView runs={runs} error={error ?? null} store={store} />
    </div>
  );
}

const meta = {
  title: "Viz/WaterfallView",
  component: Demo,
  tags: ["snapshot"],
  loaders: [async () => ({ log: await loadLog() })],
  args: { runs: null },
} satisfies Meta<typeof Demo>;

export default meta;

type Story = StoryObj<typeof meta>;

const logOf = (loaded: Record<string, unknown>) => loaded.log as AgentRun[];

/** Two agents' runs, with the wait between them folded. */
export const Default: Story = {
  render: (_args, { loaded }) => {
    const calls = logOf(loaded);
    const second = calls.findIndex((call) => call.run !== calls[0]?.run);
    const wait = 5 * 3_600_000;
    const later = (time: string) => new Date(Date.parse(time) + wait).toISOString();
    const shown = calls
      .slice(second - 8, second + 8)
      .map((call, at) =>
        at < 8 ? call : { ...call, start: later(call.start), end: later(call.end) },
      );
    return <Demo runs={shown} selected={[`run:${shown[5]?.id}`]} />;
  },
};

/** The whole log: the axis spans the calls on screen. */
export const Whole: Story = {
  render: (_args, { loaded }) => <Demo runs={logOf(loaded)} />,
};

export const Loading: Story = {};

export const Empty: Story = { args: { runs: [] } };

/** `Error` would hide the global, so the story takes that name only in the workshop. */
export const ErrorStory: Story = {
  name: "Error",
  args: { error: "agent-runs.jsonl: line 3 is not a call" },
};

/** Every result with a priced call among them, one call alone, and a window nothing ran in. */
export const AllStates: Story = {
  render: () => {
    const start = Date.parse("2026-12-01T09:00:00Z");
    const results = ["ok", "cached", "error", "timeout", "refused"] as const;
    const runs = results.map((result, at): AgentRun => {
      const begins = start + at * 4000;
      return {
        id: `call-${at}`,
        run: "run-001",
        tool: "chain_history",
        start: new Date(begins).toISOString(),
        end: new Date(begins + (result === "refused" ? 0 : 900 * (at + 1))).toISOString(),
        cost: { credits: result === "ok" ? 12.25 : 0, usd: result === "ok" ? 0.0006 : null },
        result,
        ...(at > 1 && { reason: "The node did not answer." }),
        receipts: [],
        producedIds: [],
        request: "{}",
      };
    });
    return (
      <div style={{ display: "grid", gap: "var(--space-4)" }}>
        <Demo runs={runs} height="12rem" />
        <Demo runs={runs.slice(0, 1)} height="6rem" />
        <Demo runs={runs} window={[start - 7200_000, start - 3600_000]} height="6rem" />
      </div>
    );
  },
};
