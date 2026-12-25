import type { Meta, StoryObj } from "@storybook/react-vite";
import { TooltipProvider } from "../../atoms/Tooltip";
import { Address } from "./Address";

const wallet = "GeUnfVQFq3pWbTjvbz2AAbsjtyvAa1F3";
const signature = `5Kq9${"bT3x".repeat(20)}Zt7W`;

const meta = {
  title: "Molecules/Address",
  component: Address,
  tags: ["snapshot"],
  args: { value: wallet, kind: "wallet" },
  decorators: [
    (Story) => (
      // Room above, so an open tooltip lands inside the captured story root.
      <div
        style={{
          padding: "calc(var(--space-8) * 2) var(--space-8) var(--space-6)",
          width: "var(--inspector-min)",
        }}
      >
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof Address>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Hovered, once the whole address has opened above it. */
export const Hover: Story = {
  parameters: { hover: '[data-testid="address"]', opens: '[role="tooltip"]' },
};

export const Empty: Story = { args: { value: "" } };

/** An address, a signature, longer ends, and none of each. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-2)", justifyItems: "start" }}>
      <Address value={wallet} kind="wallet" />
      <Address value={signature} kind="tx" />
      <Address value={signature} kind="tx" head={8} tail={8} />
      <Address value="" kind="wallet" />
      <Address value="" kind="tx" />
    </div>
  ),
};
