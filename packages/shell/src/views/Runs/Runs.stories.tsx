import type { AgentRun } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { TooltipProvider } from "@burn/ui";
import { createSelectionStore } from "@burn/viz";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { Runs } from "./Runs";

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
  selected?: string;
  height?: string;
};

function Demo({ runs, error, selected, height = "40rem" }: DemoProps) {
  const store = useMemo(() => {
    const created = createSelectionStore();
    if (selected !== undefined) created.getState().select([selected]);
    return created;
  }, [selected]);
  return (
    <TooltipProvider>
      <div style={{ inlineSize: "var(--inspector-min)", height }}>
        <Runs runs={runs} error={error ?? null} store={store} />
      </div>
    </TooltipProvider>
  );
}

const meta = {
  title: "Shell/Views/Runs",
  component: Demo,
  tags: ["snapshot"],
  loaders: [async () => ({ log: await loadLog() })],
  args: { runs: null },
} satisfies Meta<typeof Demo>;

export default meta;

type Story = StoryObj<typeof meta>;

const logOf = (loaded: Record<string, unknown>) => loaded.log as AgentRun[];

/** Every tool, what its calls came to, and one failed call picked. */
export const Default: Story = {
  render: (_args, { loaded }) => {
    const calls = logOf(loaded).slice(0, 60);
    const failed = calls.find((call) => call.result === "error");
    return <Demo runs={calls} {...(failed && { selected: `run:${failed.id}` })} />;
  },
};

export const Empty: Story = { args: { runs: [], height: "12rem" } };

/** `Error` would hide the global, so the story takes that name only in the workshop. */
export const ErrorStory: Story = {
  name: "Error",
  args: { error: "agent-runs.jsonl: line 3 is not a call", height: "16rem" },
};

export const Loading: Story = {
  args: { height: "16rem" },
  // The label waits, so a picture must too.
  play: async ({ canvasElement }) => {
    for (let tries = 0; tries < 100; tries += 1) {
      if (canvasElement.querySelector('[role="status"] p')?.textContent) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("the label did not appear");
  },
};

/** The whole log, one call alone, and none. */
export const AllStates: Story = {
  render: (_args, { loaded }) => (
    <div style={{ display: "grid", gap: "var(--space-6)" }}>
      <Demo runs={logOf(loaded)} height="32rem" />
      <Demo runs={logOf(loaded).slice(0, 1)} height="8rem" />
      <Demo runs={[]} height="12rem" />
    </div>
  ),
};
