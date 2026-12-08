import type { Meta, StoryObj } from "@storybook/react-vite";
import { Mono } from "./Mono";

const meta = {
  title: "Atoms/Mono",
  component: Mono,
  tags: ["snapshot"],
  args: { size: "sm", children: "GeUnfVQFq3pWbTjvbz2AAbsjtyvAa1F3" },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Mono>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Disabled values use `--text-faint`, as Text does. */
export const Disabled: Story = {
  args: { tone: "faint" },
};

const tones = ["default", "muted", "faint", "accent", "danger", "success"] as const;
const column = { display: "grid", gap: "var(--space-2)", alignContent: "start" } as const;

export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "var(--space-6)" }}>
      <div style={column}>
        {(["xs", "sm", "md"] as const).map((size) => (
          <Mono key={size} size={size}>
            {size} 5Kq9…Zt7W
          </Mono>
        ))}
      </div>
      <div style={column}>
        {tones.map((tone) => (
          <Mono key={tone} size="sm" tone={tone}>
            {tone} −0.250 SOL
          </Mono>
        ))}
      </div>
      <div style={{ ...column, justifyItems: "end" }}>
        <Mono size="sm">1,204.000</Mono>
        <Mono size="sm">88.125</Mono>
        <Mono size="sm">7.500</Mono>
        <Mono size="sm" tone="faint">
          disabled 0.000
        </Mono>
      </div>
    </div>
  ),
};
