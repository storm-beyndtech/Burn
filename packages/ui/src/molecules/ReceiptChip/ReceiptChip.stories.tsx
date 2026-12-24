import type { Meta, StoryObj } from "@storybook/react-vite";
import { TooltipProvider } from "../../atoms/Tooltip";
import { ReceiptChip } from "./ReceiptChip";

const signature = `5Kq9${"bT3x".repeat(20)}Zt7W`;
const open = () => {};

const meta = {
  title: "Molecules/ReceiptChip",
  component: ReceiptChip,
  tags: ["snapshot"],
  args: { sourceId: signature, sourceType: "tx", onOpen: open },
  decorators: [
    (Story) => (
      // Room above, so an open tooltip lands inside the captured story root.
      <div
        style={{
          padding: "calc(var(--space-8) * 3) var(--space-8) var(--space-6)",
          width: "var(--inspector-min)",
        }}
      >
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof ReceiptChip>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Hovered, once the whole signature has opened above it. */
export const Hover: Story = {
  parameters: { hover: '[data-testid="receipt-chip"]', opens: '[role="tooltip"]' },
};

/** Keyboard focus: the ring, and the whole signature in the tooltip. */
export const Focus: Story = {
  play: async ({ canvasElement }) => {
    canvasElement.querySelector<HTMLElement>('[data-testid="receipt-chip"]')?.focus();
    for (let tries = 0; tries < 100; tries += 1) {
      if (document.querySelector('[role="tooltip"]')) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("the tooltip did not open on focus");
  },
};

/** Held down. A story can't press for real, so it sets the mark the stylesheet reads as pressed. */
export const Active: Story = {
  play: ({ canvasElement }) => {
    canvasElement.querySelector('[data-testid="receipt-chip"]')?.setAttribute("data-active", "");
  },
};

/** Cited, and not there. `Error` would hide the global, so it takes that name in the workshop. */
export const ErrorStory: Story = {
  name: "Error",
  args: { sourceId: "OBS-014", sourceType: "obs", missing: true },
};

/** The four types, a short and a long one of each kind that varies, and two that are missing. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
      <ReceiptChip sourceId="OBS-014" sourceType="obs" onOpen={open} />
      <ReceiptChip sourceId={signature} sourceType="tx" onOpen={open} />
      <ReceiptChip sourceId="https://example.org/a" sourceType="url" onOpen={open} />
      <ReceiptChip
        sourceId="https://example.org/reports/2026/launch-desk.html"
        sourceType="url"
        onOpen={open}
      />
      <ReceiptChip
        sourceId="receipts/solana/2026-06-01/TX-0001.json"
        sourceType="file"
        onOpen={open}
      />
      <ReceiptChip sourceId="OBS-015" sourceType="obs" missing onOpen={open} />
      <ReceiptChip sourceId={signature} sourceType="tx" missing onOpen={open} />
    </div>
  ),
};
