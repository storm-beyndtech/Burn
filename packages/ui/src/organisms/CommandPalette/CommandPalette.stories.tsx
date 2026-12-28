import type { Meta, StoryObj } from "@storybook/react-vite";
import { CommandPalette, type PaletteGroup } from "./CommandPalette";

const commands: PaletteGroup[] = [
  {
    heading: "Recent",
    items: [
      { id: "undo", title: "Undo layout change", category: "Layout", kbd: ["Mod", "Alt", "Z"] },
    ],
  },
  {
    heading: "All commands",
    items: [
      { id: "map", title: "Show map", icon: "map", category: "View", kbd: ["Alt", "2"] },
      { id: "graph", title: "Show graph", icon: "graph", category: "View", kbd: ["Alt", "3"] },
      { id: "split", title: "Split right", category: "Layout", kbd: ["Mod", "\\"] },
      { id: "reset", title: "Reset layout", category: "Layout" },
    ],
  },
];

const files: PaletteGroup[] = [
  {
    items: [
      {
        id: "1",
        title: "WAL-001.md",
        path: "WAL-001.md",
        category: "wallets",
        marks: [0, 1, 2, 6],
      },
      {
        id: "2",
        title: "WAL-011.md",
        path: "WAL-011.md",
        category: "wallets",
        marks: [0, 1, 2, 6],
      },
      {
        id: "3",
        title: "walk-1.json",
        path: "walk-1.json",
        category: "data/raw",
        marks: [0, 1, 2, 5],
      },
    ],
  },
];

const meta = {
  title: "Organisms/CommandPalette",
  component: CommandPalette,
  tags: ["snapshot"],
  args: {
    open: true,
    label: "Commands",
    placeholder: "Do something",
    query: "",
    groups: commands,
    onOpenChange: () => {},
    onQueryChange: () => {},
    onPick: () => {},
  },
  // It stands over the page, so the page is given the room it takes.
  decorators: [
    (Story) => (
      <div style={{ height: "calc(12 * var(--palette-item-height))" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CommandPalette>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** A few letters typed: the files that have them, with the letters marked. */
export const Active: Story = {
  args: { label: "Files", placeholder: "Open a file", query: "wal1", groups: files },
};

export const Loading: Story = { args: { groups: [], note: "Reading the case…" } };

export const Empty: Story = {
  args: { query: "zzz", groups: [], note: "No command is called that." },
};

export const ErrorState: Story = {
  name: "Error",
  args: { label: "Files", groups: [], note: "The files couldn't be listed: not found" },
};

/** The commands, as they are when it opens. */
export const AllStates: Story = {};
