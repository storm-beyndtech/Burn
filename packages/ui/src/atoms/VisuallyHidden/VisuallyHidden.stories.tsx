import type { Meta, StoryObj } from "@storybook/react-vite";
import { VisuallyHidden } from "./VisuallyHidden";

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
      <button type="button">
        ×<VisuallyHidden>Close receipt</VisuallyHidden>
      </button>
    </div>
  ),
};
