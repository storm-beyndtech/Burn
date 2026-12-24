import type { Meta, StoryObj } from "@storybook/react-vite";
import { Confidence } from "./Confidence";

const meta = {
  title: "Atoms/Confidence",
  component: Confidence,
  tags: ["snapshot"],
  args: { value: 0.82 },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Confidence>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = { args: { value: null } };

/** Each number of steps, a word, and none stated, at both sizes. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "flex", gap: "var(--space-8)" }}>
      {(["sm", "md"] as const).map((size) => (
        <div key={size} style={{ display: "grid", gap: "var(--space-2)" }}>
          {[0, 0.2, 0.45, 0.7, 1, "high" as const, null].map((value) => (
            <Confidence key={value} value={value} size={size} />
          ))}
        </div>
      ))}
    </div>
  ),
};
