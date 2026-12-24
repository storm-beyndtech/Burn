import type { Meta, StoryObj } from "@storybook/react-vite";
import { TooltipProvider } from "../../atoms/Tooltip";
import { type Receipt, ReceiptsSection } from "./ReceiptsSection";

const open = () => {};
const receipts: Receipt[] = [
  { id: "OBS-014", type: "obs" },
  { id: `5Kq9${"bT3x".repeat(20)}Zt7W`, type: "tx" },
  { id: "OBS-015", type: "obs", missing: true },
  { id: "https://example.org/reports/2026/launch-desk.html", type: "url" },
  { id: "receipts/solana/2026-06-01/TX-0001.json", type: "file" },
];
const detail = "EACCES: permission denied, open 'receipts/TX-0001.json'";

const meta = {
  title: "Organisms/ReceiptsSection",
  component: ReceiptsSection,
  tags: ["snapshot"],
  args: { receipts, onOpen: open },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-4)", width: "var(--inspector-min)" }}>
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof ReceiptsSection>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = { args: { receipts: [] } };

/** `Error` would hide the global, so the story takes that name only in the workshop. */
export const ErrorStory: Story = { name: "Error", args: { error: detail, onRetry: open } };

export const Loading: Story = {
  args: { receipts: [], loading: true },
  // The label waits, so a picture must too.
  play: async ({ canvasElement }) => {
    for (let tries = 0; tries < 100; tries += 1) {
      if (canvasElement.querySelector('[role="status"] p')?.textContent) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("the label did not appear");
  },
};

/** All there, one missing, none, and couldn't be read. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-6)" }}>
      <ReceiptsSection receipts={receipts.filter(({ missing }) => !missing)} onOpen={open} />
      <ReceiptsSection receipts={receipts} onOpen={open} />
      <ReceiptsSection receipts={[]} onOpen={open} />
      <ReceiptsSection receipts={[]} error={detail} onRetry={open} onOpen={open} />
    </div>
  ),
};
