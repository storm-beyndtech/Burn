import type { Meta, StoryObj } from "@storybook/react-vite";
import { TooltipProvider } from "../../atoms/Tooltip";
import { FilterPanel, type FilterPanelProps } from "./FilterPanel";

const graph: Omit<FilterPanelProps, "onChange"> = {
  groups: [
    {
      id: "nodeKinds",
      title: "Node kinds",
      options: [
        { value: "wallet", label: "Wallet", count: 1240, token: "kindWallet" },
        { value: "tx", label: "Transaction", count: 586, token: "kindTx" },
        { value: "program", label: "Program", count: 0, token: "kindProgram" },
      ],
      selected: ["wallet", "tx"],
    },
    {
      id: "tiers",
      title: "Tiers",
      options: [
        { value: "observed", label: "Observed", count: 1810 },
        { value: "derived", label: "Derived", count: 14 },
      ],
      selected: ["observed", "derived"],
    },
  ],
  sliders: [
    {
      id: "minConfidence",
      label: "Confidence",
      value: 0.6,
      min: 0,
      max: 1,
      format: (value) => `${Math.round(value * 100)}%`,
    },
  ],
  colorGroups: [
    { query: "label:exit", token: "vizGroup1" },
    {
      query: "colour:red",
      token: "vizGroup2",
      error: 'Unknown key "colour": use kind:, id: or label:',
    },
  ],
};

const meta = {
  title: "Organisms/FilterPanel",
  component: FilterPanel,
  tags: ["snapshot"],
  args: { ...graph, onChange: () => {} },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)", width: "var(--inspector-min)" }}>
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof FilterPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** A view with nothing to filter. */
export const Empty: Story = { args: { groups: [], sliders: [], colorGroups: undefined as never } };

/** The full graph stack, and the empty panel. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-6)" }}>
      <FilterPanel {...graph} onChange={() => {}} />
      <FilterPanel groups={[]} sliders={[]} onChange={() => {}} />
    </div>
  ),
};
