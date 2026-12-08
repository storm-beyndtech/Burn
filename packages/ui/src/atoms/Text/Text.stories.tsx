import type { Meta, StoryObj } from "@storybook/react-vite";
import { Text } from "./Text";

const meta = {
  title: "Atoms/Text",
  component: Text,
  tags: ["snapshot"],
  args: { size: "md", children: "Funding wallet received 412.5 SOL from the launch desk" },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Text>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Disabled text uses `--text-faint` (04-design-tokens: "placeholders and disabled text"). */
export const Disabled: Story = {
  args: { tone: "faint" },
};

const sizes = ["xs", "sm", "md", "lg", "h2", "h1"] as const;
const tones = ["default", "muted", "faint", "accent", "danger", "success"] as const;
const column = { display: "grid", gap: "var(--space-2)", alignContent: "start" } as const;

export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "var(--space-6)" }}>
      <div style={column}>
        {sizes.map((size) => (
          <Text key={size} size={size}>
            Size {size}
          </Text>
        ))}
      </div>
      <div style={column}>
        {sizes.map((size) => (
          <Text key={size} size={size} weight="semibold">
            Semibold {size}
          </Text>
        ))}
      </div>
      <div style={column}>
        {tones.map((tone) => (
          <Text key={tone} size="md" tone={tone}>
            Tone {tone}
          </Text>
        ))}
      </div>
      <div style={{ ...column, maxWidth: "var(--sidebar-min)" }}>
        <Text size="sm" truncate>
          Truncated: GeUnfVQFq3pWbTjvbz2AAbsjtyvAa1F3 sent to the bridge
        </Text>
        <Text size="sm" tone="faint">
          Disabled (faint)
        </Text>
      </div>
    </div>
  ),
};
