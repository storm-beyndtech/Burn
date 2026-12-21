import type { Meta, StoryObj } from "@storybook/react-vite";
import { Legend, type LegendItem } from "./Legend";

const kinds: LegendItem[] = [
  { label: "Wallet", token: "kindWallet", shape: "circle" },
  { label: "Transaction", token: "kindTx", shape: "square" },
  { label: "Token", token: "kindToken", shape: "circle" },
  { label: "Program", token: "kindProgram", shape: "square" },
];

const tiers: LegendItem[] = [
  { label: "Observed", token: "evidenceObserved", shape: "line" },
  { label: "Derived", token: "evidenceDerived", shape: "line" },
  { label: "Hypothesis", token: "evidenceHypothesis", shape: "line" },
];

const meta = {
  title: "Molecules/Legend",
  component: Legend,
  tags: ["snapshot"],
  args: { items: kinds },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Legend>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The pointer over a row: its label comes to the foreground. */
export const Hover: Story = { parameters: { hover: "li:nth-child(2)" } };

/** Node kinds, evidence tiers and colour groups. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-4)" }}>
      <Legend items={kinds} />
      <Legend items={tiers} />
      <Legend
        items={[
          { label: "kind:wallet funder", token: "vizGroup1", shape: "circle" },
          { label: "label:exit", token: "vizGroup2", shape: "circle" },
        ]}
      />
    </div>
  ),
};
