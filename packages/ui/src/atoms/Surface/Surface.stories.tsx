import type { Meta, StoryObj } from "@storybook/react-vite";
import { Surface } from "./Surface";

const meta = {
  title: "Atoms/Surface",
  component: Surface,
  tags: ["snapshot"],
  args: { level: 2, children: "Centre group content on surface 2" },
  decorators: [
    (Story) => (
      <Surface level={0} style={{ padding: "var(--space-6)" }}>
        <Story />
      </Surface>
    ),
  ],
} satisfies Meta<typeof Surface>;

export default meta;

type Story = StoryObj<typeof meta>;

const pad = { padding: "var(--space-4)" };

export const Default: Story = {
  render: (args) => <Surface {...args} style={pad} />,
};

export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-4)" }}>
      {([0, 1, 2, 3] as const).map((level) => (
        <div
          key={level}
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-4)" }}
        >
          <Surface level={level} style={pad}>
            Level {level}
          </Surface>
          <Surface level={level} bordered style={pad}>
            Level {level}, bordered
          </Surface>
        </div>
      ))}
    </div>
  ),
};
