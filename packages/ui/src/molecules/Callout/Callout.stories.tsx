import type { Meta, StoryObj } from "@storybook/react-vite";
import { Callout } from "./Callout";

const meta = {
  title: "Molecules/Callout",
  component: Callout,
  tags: ["snapshot"],
  args: {
    tone: "info",
    title: "Times are UTC",
    children: "Every time in this case is the block's own time, in UTC.",
  },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-4)", width: "var(--inspector-max)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Callout>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The four tones, one with no title, and one holding paragraphs and a long signature. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <Callout tone="info" title="Times are UTC">
        Every time in this case is the block's own time, in UTC.
      </Callout>
      <Callout tone="warning" title="Read from one endpoint">
        A second endpoint hasn't confirmed these transactions.
      </Callout>
      <Callout tone="danger" title="A receipt doesn't match">
        <p>The transaction on chain differs from the one this case saved:</p>
        <p>{`5Kq9${"bT3x".repeat(20)}Zt7W`}</p>
      </Callout>
      <Callout tone="missing" title="1 receipt is missing">
        OBS-014 is cited here and isn't in the case.
      </Callout>
      <Callout tone="info">A note with no title.</Callout>
    </div>
  ),
};
