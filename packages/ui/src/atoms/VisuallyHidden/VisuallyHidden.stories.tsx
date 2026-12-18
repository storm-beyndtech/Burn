import type { Meta, StoryObj } from "@storybook/react-vite";
import { VisuallyHidden } from "./VisuallyHidden";

// A stand-in icon button until IconButton lands (BW-06-C02), in theme colours rather than the
// browser's (theme coverage, BW-03-06).
const button = {
  padding: "var(--space-1) var(--space-2)",
  border: "var(--border-width) solid var(--border)",
  borderRadius: "var(--radius-control)",
  background: "var(--surface-1)",
  color: "var(--text)",
  font: "inherit",
  outlineColor: "var(--focus-ring)",
  outlineOffset: "var(--focus-offset)",
} as const;

const meta = {
  title: "Atoms/VisuallyHidden",
  component: VisuallyHidden,
  tags: ["snapshot"],
  args: { children: ", 3 of 4 receipts verified" },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof VisuallyHidden>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Only the visible label shows; the hidden text is read after it. */
export const Default: Story = {
  render: (args) => (
    <p style={{ margin: "var(--space-0)" }}>
      Claim supported
      <VisuallyHidden {...args} />
    </p>
  ),
};

export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-3)", justifyItems: "start" }}>
      <p style={{ margin: "var(--space-0)" }}>
        Claim supported
        <VisuallyHidden>, 3 of 4 receipts verified</VisuallyHidden>
      </p>
      <button type="button" style={button}>
        ×<VisuallyHidden>Close receipt</VisuallyHidden>
      </button>
    </div>
  ),
};
