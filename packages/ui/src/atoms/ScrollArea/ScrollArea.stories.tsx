import type { Meta, StoryObj } from "@storybook/react-vite";
import { ScrollArea } from "./ScrollArea";

const rows = Array.from(
  { length: 40 },
  (_, index) => `Receipt ${String(index + 1).padStart(2, "0")}`,
);

const row = {
  display: "flex",
  alignItems: "center",
  height: "var(--row-height)",
  paddingInline: "var(--space-3)",
  whiteSpace: "nowrap",
} as const;

const box = {
  display: "grid",
  width: "var(--sidebar-min)",
  height: "var(--inspector-min)",
} as const;

const meta = {
  title: "Atoms/ScrollArea",
  component: ScrollArea,
  tags: ["snapshot"],
  args: { "aria-label": "Receipts" },
  render: (args) => (
    <div style={box}>
      <ScrollArea {...args}>
        {rows.map((label) => (
          <div key={label} style={row}>
            {label}
          </div>
        ))}
      </ScrollArea>
    </div>
  ),
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)", color: "var(--text-muted)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ScrollArea>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The scrollbar comes with the pointer. The workshop's test setup hovers before the snapshot. */
export const Hover: Story = {
  parameters: {
    hover: '[data-testid="scroll-area"]',
    opens: '[data-testid="scroll-area-thumb"]',
  },
};

const wide = { ...row, width: "var(--palette-width)" };

export const AllStates: Story = {
  render: () => (
    <div style={{ display: "flex", gap: "var(--space-6)" }}>
      {(["y", "x", "both"] as const).map((axis) => (
        <div key={axis} style={box}>
          <ScrollArea axis={axis} aria-label={`Receipts, ${axis} axis`}>
            {(axis === "x" ? rows.slice(0, 6) : rows).map((label) => (
              <div key={label} style={axis === "y" ? row : wide}>
                {label} · axis {axis}
              </div>
            ))}
          </ScrollArea>
        </div>
      ))}
    </div>
  ),
};
