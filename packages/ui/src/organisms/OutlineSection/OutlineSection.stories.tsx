import type { Meta, StoryObj } from "@storybook/react-vite";
import { TooltipProvider } from "../../atoms/Tooltip";
import { type Heading, OutlineSection } from "./OutlineSection";

const jump = () => {};
const headings: Heading[] = [
  { depth: 1, text: "The launch desk", id: "the-launch-desk" },
  { depth: 2, text: "What was seen", id: "what-was-seen" },
  { depth: 3, text: "The first hour, before anyone outside the desk had bought", id: "first-hour" },
  { depth: 3, text: "The payouts", id: "the-payouts" },
  { depth: 2, text: "What is still open", id: "what-is-still-open" },
];

const meta = {
  title: "Organisms/OutlineSection",
  component: OutlineSection,
  tags: ["snapshot"],
  args: { headings, onJump: jump },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-4)", width: "var(--inspector-min)" }}>
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof OutlineSection>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = { args: { headings: [] } };

/** From level 1, from level 2, and none. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-6)" }}>
      <OutlineSection headings={headings} onJump={jump} />
      <OutlineSection headings={headings.slice(1)} onJump={jump} />
      <OutlineSection headings={[]} onJump={jump} />
    </div>
  ),
};
