import type { Meta, StoryObj } from "@storybook/react-vite";
import { MiddleTruncate } from "./MiddleTruncate";

const address = "GeUnfVQFq3pWbTjvbz2AAbsjtyvAa1F3";

const meta = {
  title: "Atoms/MiddleTruncate",
  component: MiddleTruncate,
  tags: ["snapshot"],
  args: { value: address },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)", fontFamily: "var(--font-mono)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof MiddleTruncate>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Selecting it selects the whole value, so that is what a copy holds. */
export const Default: Story = {
  play: ({ canvasElement }) => {
    const selection = window.getSelection();
    const root = canvasElement.querySelector('[data-testid="middle-truncate"]');
    if (!root || !selection) throw new Error("nothing to select");
    selection.selectAllChildren(root);
    const copied = selection.toString();
    selection.removeAllRanges();
    if (copied !== address) throw new Error(`a copy would hold "${copied}"`);
  },
};

/** An address, a signature with longer ends, one end alone, and an ID short enough to show. */
export const AllStates: Story = {
  render: () => (
    <span style={{ display: "grid", gap: "var(--space-2)" }}>
      <span>
        <MiddleTruncate value={address} />
      </span>
      <span>
        <MiddleTruncate value={`5Kq9${"bT3x".repeat(20)}Zt7W`} head={8} tail={8} />
      </span>
      <span>
        <MiddleTruncate value={address} head={8} tail={0} />
      </span>
      <span>
        <MiddleTruncate value="OBS-014" />
      </span>
    </span>
  ),
};
