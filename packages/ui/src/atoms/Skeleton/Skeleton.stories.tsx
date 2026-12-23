import type { Meta, StoryObj } from "@storybook/react-vite";
import { Skeleton } from "./Skeleton";

const meta = {
  title: "Atoms/Skeleton",
  component: Skeleton,
  tags: ["snapshot"],
  decorators: [
    (Story) => (
      <div style={{ width: "var(--sidebar-min)", padding: "var(--space-3)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Skeleton>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Loading: Story = { args: { lines: 3 } };

/** One line, a narrow one, a control's height and a paragraph. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-4)" }}>
      <Skeleton />
      <Skeleton width="40%" />
      <Skeleton width="50%" height="controlMd" />
      <Skeleton lines={4} />
    </div>
  ),
};
