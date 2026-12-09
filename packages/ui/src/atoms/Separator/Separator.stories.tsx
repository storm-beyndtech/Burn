import type { Meta, StoryObj } from "@storybook/react-vite";
import { Separator } from "./Separator";

const meta = {
  title: "Atoms/Separator",
  component: Separator,
  tags: ["snapshot"],
  args: { orientation: "horizontal" },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)", color: "var(--text-muted)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Separator>;

export default meta;

type Story = StoryObj<typeof meta>;

const stack = { display: "grid", gap: "var(--space-2)", width: "var(--sidebar-min)" } as const;
const row = { display: "flex", gap: "var(--space-3)", height: "var(--tab-height)" } as const;

export const Default: Story = {
  render: (args) => (
    <div style={stack}>
      <span>Above</span>
      <Separator {...args} />
      <span>Below</span>
    </div>
  ),
};

export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-6)" }}>
      {([0, 1, 2] as const).map((inset) => (
        <div key={inset} style={{ display: "flex", gap: "var(--space-8)" }}>
          <div style={stack}>
            <span>Horizontal, inset {inset}</span>
            <Separator orientation="horizontal" inset={inset} />
            <span>Below</span>
          </div>
          <div style={row}>
            <span>Vertical, inset {inset}</span>
            <Separator orientation="vertical" inset={inset} />
            <span>Next</span>
          </div>
        </div>
      ))}
    </div>
  ),
};
