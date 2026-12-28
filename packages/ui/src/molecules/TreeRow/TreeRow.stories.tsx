import type { Meta, StoryObj } from "@storybook/react-vite";
import { TreeRow } from "./TreeRow";

const meta = {
  title: "Molecules/TreeRow",
  component: TreeRow,
  tags: ["snapshot"],
  args: { depth: 0, label: "00_CASE.md", path: "00_CASE.md", kind: "file" },
  decorators: [
    (Story) => (
      <div
        role="tree"
        aria-label="Files"
        style={{ width: "var(--sidebar-min)", padding: "var(--space-2)" }}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TreeRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Hover: Story = { parameters: { hover: '[data-testid="tree-row"]' } };

/** Where the keys are, while the tree has the focus. */
export const Focus: Story = { args: { focused: true } };

/** The file on screen now. */
export const Active: Story = { args: { selected: true } };

/** Folders shut and open, files under them, the one on screen, and a name too long for the row. */
export const AllStates: Story = {
  render: () => (
    <>
      <TreeRow depth={0} label="data" path="data" kind="folder" decorations="7" />
      <TreeRow
        depth={0}
        label="entities"
        path="entities"
        kind="folder"
        expanded
        decorations="438"
      />
      <TreeRow
        depth={1}
        label="wallets"
        path="entities/wallets"
        kind="folder"
        expanded
        decorations="76"
      />
      <TreeRow
        depth={2}
        label="WAL-001.md"
        path="entities/wallets/WAL-001.md"
        kind="file"
        selected
      />
      <TreeRow
        depth={2}
        label="WAL-002.md"
        path="entities/wallets/WAL-002.md"
        kind="file"
        focused
      />
      <TreeRow
        depth={2}
        label="the-wallet-that-pays-for-every-launch.md"
        path="entities/wallets/the-wallet-that-pays-for-every-launch.md"
        kind="file"
      />
      <TreeRow depth={0} label="transfers.csv" path="transfers.csv" kind="file" />
      <TreeRow depth={0} label="LICENSE" path="LICENSE" kind="file" />
    </>
  ),
};
