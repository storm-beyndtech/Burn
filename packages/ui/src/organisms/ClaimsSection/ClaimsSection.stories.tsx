import type { Meta, StoryObj } from "@storybook/react-vite";
import { TooltipProvider } from "../../atoms/Tooltip";
import { type Claim, ClaimsSection } from "./ClaimsSection";

const open = () => {};
const claims: Claim[] = [
  {
    id: "CLM-003",
    text: "One person runs both desks.",
    tier: "hypothesis",
    confidence: null,
    receipts: [],
  },
  {
    id: "CLM-001",
    text: "WAL-001 paid the creator of TOK-014 an hour before the launch.",
    tier: "observed",
    confidence: 0.96,
    receipts: [
      { id: "OBS-014", type: "obs" },
      { id: `5Kq9${"bT3x".repeat(20)}Zt7W`, type: "tx" },
    ],
  },
  {
    id: "CLM-002",
    text: "The same wallet stands behind eight of the twelve launches.",
    tier: "derived",
    confidence: 0.7,
    receipts: [{ id: "OBS-015", type: "obs", missing: true }],
  },
];
const many = Array.from(
  { length: 9 },
  (_, index): Claim => ({
    id: `CLM-1${index}`,
    name: `CLM-1${index}`,
    text: `Launch ${index + 1} was paid for by WAL-001.`,
    tier: "observed",
    confidence: 0.9,
    receipts: [{ id: "OBS-014", type: "obs" }],
  }),
);
const detail = "CLM-002.md: line 4: a claim needs a tier";

const meta = {
  title: "Organisms/ClaimsSection",
  component: ClaimsSection,
  tags: ["snapshot"],
  args: { claims, onOpen: open },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-4)", width: "var(--inspector-min)" }}>
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof ClaimsSection>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** `Error` would hide the global, so the story takes that name only in the workshop. */
export const ErrorStory: Story = { name: "Error", args: { error: detail, onRetry: open } };

export const Loading: Story = {
  args: { claims: [], loading: true },
  // The label waits, so a picture must too.
  play: async ({ canvasElement }) => {
    for (let tries = 0; tries < 100; tries += 1) {
      if (canvasElement.querySelector('[role="status"] p')?.textContent) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("the label did not appear");
  },
};

/** More of a tier than are listed at first. */
export const Long: Story = { args: { claims: many } };

/** One in each tier, only a guess, and couldn't be read. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-6)" }}>
      <ClaimsSection claims={claims} onOpen={open} />
      <ClaimsSection claims={claims.slice(0, 1)} onOpen={open} />
      <ClaimsSection claims={[]} error={detail} onRetry={open} onOpen={open} />
    </div>
  ),
};
