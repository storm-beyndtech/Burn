import { TooltipProvider } from "@burn/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { CodeViewer } from "./CodeViewer";

const json = `${JSON.stringify(
  {
    slot: 483134776,
    blockTime: 1780272180,
    transaction: {
      message: {
        accountKeys: ["payer", "receiver", "program"],
        instructions: [{ programIdIndex: 2 }],
      },
      signatures: ["made up for this story"],
    },
    meta: { err: null, fee: 5000, status: { ok: true }, logMessages: [] },
  },
  null,
  2,
)}\n`;
const csv = `signature,block_time,source,target,lamports
one,2026-06-01T00:03:00Z,WAL-001,INT-017,5000000000
two,2026-06-01T00:04:10Z,INT-017,INT-226,2500000000
three,2026-06-01T00:04:12Z,INT-017,INT-172,a long note in the last column that has to go on to a second line to be read whole
`;
const retry = () => {};

const meta = {
  title: "Viewers/CodeViewer",
  component: CodeViewer,
  tags: ["snapshot"],
  args: { title: "response.json", text: json, language: "json" },
  decorators: [
    (Story) => (
      <TooltipProvider>
        <div style={{ height: "26rem" }}>
          <Story />
        </div>
      </TooltipProvider>
    ),
  ],
} satisfies Meta<typeof CodeViewer>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = { args: { title: "empty.csv", text: "", language: "text" } };

/** `Error` would hide the global, so the story takes that name only in the workshop. */
export const ErrorStory: Story = {
  name: "Error",
  args: { text: "", error: "It isn't text (UTF-8).", onRetry: retry },
};

export const Loading: Story = {
  args: { text: "", loading: true },
  // The label waits, so a picture must too.
  play: async ({ canvasElement }) => {
    for (let tries = 0; tries < 100; tries += 1) {
      if (canvasElement.querySelector('[role="status"] p')?.textContent) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("the label did not appear");
  },
};

/** Folded to its outline, plain text with a line that wraps, and text to edit. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateRows: "repeat(3, 12rem)", gap: "var(--space-4)" }}>
      <CodeViewer title="folded.json" text={json} language="json" />
      <CodeViewer title="transfers.csv" text={csv} />
      <CodeViewer title="note.txt" text={"A note to edit.\n"} readOnly={false} onChange={retry} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    canvasElement.querySelector<HTMLElement>('button[aria-label="Fold all"]')?.click();
    if (!canvasElement.querySelector(".cm-foldPlaceholder")) throw new Error("nothing folded");
  },
};
