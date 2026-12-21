import type { Meta, StoryObj } from "@storybook/react-vite";
import { Badge } from "./Badge";

const meta = {
  title: "Atoms/Badge",
  component: Badge,
  tags: ["snapshot"],
  args: { children: "3" },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Badge>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

const tones = ["neutral", "accent", "danger", "warning", "success"] as const;

/** Every tone, with a one-digit count, a wide count and a word. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      {tones.map((tone) => (
        <div key={tone} style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
          <Badge tone={tone}>3</Badge>
          <Badge tone={tone}>1,281</Badge>
          <Badge tone={tone}>new</Badge>
        </div>
      ))}
    </div>
  ),
};
