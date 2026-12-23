import type { Meta, StoryObj } from "@storybook/react-vite";
import { VizTooltip } from "./VizTooltip";

const transfer = [
  { label: "From", value: "7xKX…3fQp" },
  { label: "To", value: "Hb2W…9aLm" },
  { label: "Amount", value: "1,250.00 SOL" },
  { label: "Time", value: "08-24 21:43:42 UTC" },
];

const meta = {
  title: "Viz/Parts/VizTooltip",
  component: VizTooltip,
  tags: ["snapshot"],
  args: { rows: transfer, x: 24, y: 16 },
  decorators: [
    (Story) => (
      // A chart-sized box: the readout is placed inside it.
      <div
        style={{
          position: "relative",
          height: "calc(var(--space-8) * 5)",
          width: "var(--palette-width)",
        }}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof VizTooltip>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** A transfer, a node and a one-row readout, side by side. */
export const AllStates: Story = {
  render: () => (
    <div
      style={{
        position: "relative",
        height: "calc(var(--space-8) * 5)",
        width: "var(--palette-width)",
      }}
    >
      <VizTooltip rows={transfer} x={0} y={0} />
      <VizTooltip
        rows={[
          { label: "Wallet", value: "7xKX…3fQp" },
          { label: "Degree", value: "42" },
        ]}
        x={240}
        y={0}
      />
      <VizTooltip rows={[{ label: "Transfers", value: "1,826" }]} x={420} y={0} />
    </div>
  ),
};
