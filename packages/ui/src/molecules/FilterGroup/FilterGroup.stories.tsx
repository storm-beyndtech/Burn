import type { Meta, StoryObj } from "@storybook/react-vite";
import { FilterGroup, type FilterOption } from "./FilterGroup";

const kinds: FilterOption[] = [
  { value: "wallet", label: "Wallet", count: 1240, token: "kindWallet" },
  { value: "tx", label: "Transaction", count: 586, token: "kindTx" },
  { value: "token", label: "Token", count: 12, token: "kindToken" },
];

const meta = {
  title: "Molecules/FilterGroup",
  component: FilterGroup,
  tags: ["snapshot"],
  args: { title: "Node kinds", options: kinds, selected: ["wallet", "tx"], onChange: () => {} },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)", width: "var(--sidebar-min)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FilterGroup>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The pointer over a row: the hover fill. */
export const Hover: Story = { parameters: { hover: "label:nth-of-type(3)" } };

/** Keyboard focus: the ring around the first box. */
export const Focus: Story = {
  play: ({ canvasElement }) => {
    canvasElement.querySelector<HTMLElement>('input[type="checkbox"]')?.focus();
  },
};

/** A value nothing has (count 0): faint, and it can't be checked. */
export const Disabled: Story = {
  args: {
    options: [...kinds, { value: "program", label: "Program", count: 0, token: "kindProgram" }],
  },
};

/** No values yet. */
export const Empty: Story = { args: { options: [], selected: [] } };

/** Kinds with some on, tiers without swatches, and an empty group. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-4)" }}>
      <FilterGroup
        title="Node kinds"
        options={[...kinds, { value: "program", label: "Program", count: 0, token: "kindProgram" }]}
        selected={["wallet", "tx"]}
        onChange={() => {}}
      />
      <FilterGroup
        title="Tiers"
        options={[
          { value: "observed", label: "Observed", count: 1810 },
          { value: "derived", label: "Derived", count: 14 },
          { value: "hypothesis", label: "Hypothesis", count: 2 },
        ]}
        selected={["observed"]}
        onChange={() => {}}
      />
      <FilterGroup title="Edge kinds" options={[]} selected={[]} onChange={() => {}} />
    </div>
  ),
};
