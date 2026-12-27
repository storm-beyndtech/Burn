import type { Meta, StoryObj } from "@storybook/react-vite";
import { TooltipProvider } from "../../atoms/Tooltip";
import { type ClaimReceipt, ClaimRow } from "./ClaimRow";

const open = () => {};
const claim = '[data-testid="claim-row"]';
const backed: ClaimReceipt[] = [
  { id: "OBS-014", type: "obs" },
  { id: `5Kq9${"bT3x".repeat(20)}Zt7W`, type: "tx" },
];
const missing: ClaimReceipt[] = [
  { id: "OBS-014", type: "obs" },
  { id: "OBS-015", type: "obs", missing: true },
];
const text = "WAL-001 paid the creator of TOK-014 an hour before the launch.";

const meta = {
  title: "Molecules/ClaimRow",
  component: ClaimRow,
  tags: ["snapshot"],
  args: {
    text,
    name: "CLM-014",
    tier: "observed",
    confidence: 0.96,
    receipts: backed,
    onOpen: open,
  },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-4)", width: "var(--inspector-min)" }}>
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof ClaimRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Hover: Story = { parameters: { hover: claim } };

export const Focus: Story = {
  play: ({ canvasElement }) => canvasElement.querySelector<HTMLElement>(claim)?.focus(),
};

/** Held down. A story can't press for real, so it sets the mark the stylesheet reads as pressed. */
export const Active: Story = {
  play: ({ canvasElement }) => {
    canvasElement.querySelector(claim)?.setAttribute("data-active", "");
  },
};

/** One receipt is missing. `Error` would hide the global, so it takes that name in the workshop. */
export const ErrorStory: Story = { name: "Error", args: { receipts: missing } };

/** Backed, a receipt missing, no receipt at all, and a confidence the case doesn't state. */
export const AllStates: Story = {
  render: () => {
    const row = { onOpen: open };
    return (
      <>
        <ClaimRow
          {...row}
          name="CLM-014"
          tier="observed"
          confidence={0.96}
          receipts={backed}
          text={text}
        />
        <ClaimRow
          {...row}
          tier="derived"
          confidence={0.7}
          receipts={missing}
          text="The same wallet stands behind eight of the twelve launches."
        />
        <ClaimRow
          {...row}
          tier="hypothesis"
          confidence={null}
          receipts={[]}
          text="One person runs both desks."
        />
      </>
    );
  },
};
