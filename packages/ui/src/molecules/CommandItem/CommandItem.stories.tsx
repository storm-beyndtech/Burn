import type { Meta, StoryObj } from "@storybook/react-vite";
import { CommandItem } from "./CommandItem";

const meta = {
  title: "Molecules/CommandItem",
  component: CommandItem,
  tags: ["snapshot"],
  args: { title: "Show map", icon: "map", category: "View", kbd: ["Alt", "2"], role: "option" },
  decorators: [
    (Story) => (
      <div role="listbox" aria-label="Commands" style={{ width: "var(--inspector-max)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CommandItem>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The row the keys are on. */
export const Active: Story = { args: { "aria-selected": true } };

export const Disabled: Story = { args: { "aria-disabled": true } };

/** Commands with and without a glyph or keys, files with the letters typed, and a name too long. */
export const AllStates: Story = {
  render: () => (
    <>
      <CommandItem
        role="option"
        title="Show graph"
        icon="graph"
        category="View"
        kbd={["Alt", "3"]}
      />
      <CommandItem
        role="option"
        aria-selected
        title="Split right"
        category="Layout"
        kbd={["Mod", "\\"]}
      />
      <CommandItem role="option" title="Reset layout" category="Layout" />
      <CommandItem
        role="option"
        title="WAL-001.md"
        path="wallets/WAL-001.md"
        category="wallets"
        marks={[0, 1, 2, 6]}
      />
      <CommandItem
        role="option"
        title="desk_coins.json"
        path="data/raw/desk_coins.json"
        category="data/raw/2026-06/first-pass/kept-for-the-second-reader"
        marks={[0, 1, 2, 3]}
      />
      <CommandItem
        role="option"
        title="a-very-long-file-name-that-says-everything-there-is-to-say-about-its-own-contents.csv"
        path="a.csv"
        category="data"
      />
    </>
  ),
};
