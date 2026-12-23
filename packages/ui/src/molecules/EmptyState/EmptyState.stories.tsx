import type { Meta, StoryObj } from "@storybook/react-vite";
import { EmptyState } from "./EmptyState";

const meta = {
  title: "Molecules/EmptyState",
  component: EmptyState,
  tags: ["snapshot"],
  args: {
    icon: "info",
    title: "Nothing selected",
    body: "Select a wallet or a launch to see what is known about it.",
  },
  decorators: [
    (Story) => (
      <div style={{ width: "var(--inspector-min)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EmptyState>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

/** The title alone, with a body, and with an action. */
export const AllStates: Story = {
  render: () => (
    <>
      <EmptyState icon="search" title="No matches" />
      <EmptyState icon="info" title="Nothing selected" body="Select a wallet or a launch." />
      <EmptyState
        icon="wallet"
        title="No wallets in this case"
        body="Paste an address to read its transactions."
        action={{ label: "Fetch a wallet", onClick: () => {} }}
      />
    </>
  ),
};
