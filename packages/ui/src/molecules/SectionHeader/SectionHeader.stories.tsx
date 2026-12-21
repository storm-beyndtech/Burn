import type { Meta, StoryObj } from "@storybook/react-vite";
import { IconButton } from "../../atoms/IconButton";
import { TooltipProvider } from "../../atoms/Tooltip";
import { SectionHeader } from "./SectionHeader";

const meta = {
  title: "Molecules/SectionHeader",
  component: SectionHeader,
  tags: ["snapshot"],
  args: { title: "Wallets", count: 24, onToggle: () => {} },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)", width: "var(--sidebar-min)" }}>
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof SectionHeader>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The pointer over it: the title brightens to the foreground. */
export const Hover: Story = { parameters: { hover: "h3 button" } };

/** Keyboard focus: the focus ring around the toggle. */
export const Focus: Story = {
  play: ({ canvasElement }) => {
    canvasElement.querySelector<HTMLElement>("h3 button")?.focus();
  },
};

/** Toggled closed: the chevron points right. */
export const Active: Story = { args: { collapsed: true } };

/** Open with actions, closed, and with no count. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-2)" }}>
      <SectionHeader
        title="Wallets"
        count={24}
        onToggle={() => {}}
        actions={<IconButton icon="plus" label="Add wallet" size="sm" />}
      />
      <SectionHeader title="Transactions" count={312} collapsed onToggle={() => {}} />
      <SectionHeader title="Notes" onToggle={() => {}} />
    </div>
  ),
};
