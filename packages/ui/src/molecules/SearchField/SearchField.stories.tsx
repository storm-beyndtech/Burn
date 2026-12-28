import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { SearchField } from "./SearchField";

const meta = {
  title: "Molecules/SearchField",
  component: SearchField,
  tags: ["snapshot"],
  args: { label: "Search the case", value: "", onChange: () => {}, kbd: ["Mod", "K"] },
  render: (args) => {
    const [value, setValue] = useState(args.value);
    return <SearchField {...args} value={value} onChange={setValue} />;
  },
  decorators: [
    (Story) => (
      <div style={{ width: "var(--sidebar-min)", padding: "var(--space-2)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SearchField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Hover: Story = { parameters: { hover: "input" } };

export const Focus: Story = {
  play: ({ canvasElement }) => canvasElement.querySelector("input")?.focus(),
};

/** With words in it: the button that empties it takes the place of the keys. */
export const Active: Story = { args: { value: "Hub H" } };

export const ErrorState: Story = { name: "Error", args: { value: "x", invalid: true } };

/** Empty with keys and without, with words, with too many words, and refused. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-2)" }}>
      <SearchField label="Search the case" value="" onChange={() => {}} kbd={["Mod", "K"]} />
      <SearchField label="Search wallets" value="" onChange={() => {}} />
      <SearchField label="Search the first" value="Hub H" onChange={() => {}} />
      <SearchField
        label="Search the second"
        value="every wallet that was paid by the hub in June"
        onChange={() => {}}
      />
      <SearchField label="Search the third" value="x" onChange={() => {}} invalid />
    </div>
  ),
};
