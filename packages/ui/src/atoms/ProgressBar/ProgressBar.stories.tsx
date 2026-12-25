import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProgressBar } from "./ProgressBar";

const meta = {
  title: "Atoms/ProgressBar",
  component: ProgressBar,
  tags: ["snapshot"],
  args: { label: "Reading the chain" },
  decorators: [
    (Story) => (
      <div style={{ width: "var(--sidebar-min)", padding: "var(--space-3)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ProgressBar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { value: 0.4 } };

export const Loading: Story = {};

/** Nothing yet, barely started, half, done, and nobody knows. */
export const AllStates: Story = {
  render: ({ label }) => (
    <div style={{ display: "grid", gap: "var(--space-4)" }}>
      <ProgressBar label={label} value={0} />
      <ProgressBar label={label} value={0.02} />
      <ProgressBar label={label} value={0.5} />
      <ProgressBar label={label} value={1} />
      <ProgressBar label={label} />
    </div>
  ),
};
