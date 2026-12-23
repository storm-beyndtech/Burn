import type { Meta, StoryObj } from "@storybook/react-vite";
import { ListRow } from "./ListRow";

const meta = {
  title: "Molecules/ListRow",
  component: ListRow,
  tags: ["snapshot"],
  args: { icon: "wallet", primary: "WAL-001", secondary: "Pays for every launch", meta: "324" },
  decorators: [
    (Story) => (
      <div style={{ width: "var(--sidebar-min)", padding: "var(--space-2)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ListRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Hover: Story = { parameters: { hover: '[data-testid="list-row"]' } };

export const Focus: Story = {
  play: ({ canvasElement }) =>
    canvasElement.querySelector<HTMLElement>('[data-testid="list-row"]')?.focus(),
};

/** The row whose item is shown now. */
export const Active: Story = { args: { selected: true } };

export const Disabled: Story = { args: { disabled: true } };

/** One line, two lines, words too long for the row, the current one and one that is off. */
export const AllStates: Story = {
  render: () => (
    <>
      <ListRow primary="One line" />
      <ListRow icon="token" primary="TOK-014" meta="06-01 00:03" />
      <ListRow
        icon="wallet"
        primary="WAL-001"
        secondary="Pays for every launch"
        meta="324"
        selected
      />
      <ListRow
        icon="hypothesis"
        primary="The same desk runs both farms, paid from one wallet"
        secondary="Two receipts for it, none against it so far"
        meta="2"
      />
      <ListRow icon="receipt" primary="Not fetched yet" disabled />
    </>
  ),
};
