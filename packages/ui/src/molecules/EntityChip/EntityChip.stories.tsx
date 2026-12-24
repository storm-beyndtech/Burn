import type { Meta, StoryObj } from "@storybook/react-vite";
import { TooltipProvider } from "../../atoms/Tooltip";
import { EntityChip } from "./EntityChip";

const wallet = "GeUnfVQFq3pWbTjvbz2AAbsjtyvAa1F3";
const open = () => {};
const chip = '[data-testid="entity-chip"]';

const meta = {
  title: "Molecules/EntityChip",
  component: EntityChip,
  tags: ["snapshot"],
  args: { kind: "wallet", id: wallet, evidence: "observed", onOpen: open },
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
} satisfies Meta<typeof EntityChip>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Hover: Story = { parameters: { hover: chip, opens: '[role="tooltip"]' } };

/** Keyboard focus: the ring, and the whole address in the tooltip. */
export const Focus: Story = {
  play: async ({ canvasElement }) => {
    canvasElement.querySelector<HTMLElement>(chip)?.focus();
    for (let tries = 0; tries < 100; tries += 1) {
      if (document.querySelector('[role="tooltip"]')) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("the tooltip did not open on focus");
  },
};

/** Held down. A story can't press for real, so it sets the mark the stylesheet reads as pressed. */
export const Active: Story = {
  play: ({ canvasElement }) => {
    canvasElement.querySelector(chip)?.setAttribute("data-active", "");
  },
};

export const Disabled: Story = { args: { disabled: true } };

/** The four kinds, named and not, each tier, a name too long for its line, and one that is off. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
      <EntityChip kind="wallet" id={wallet} label="WAL-001" evidence="observed" onOpen={open} />
      <EntityChip kind="token" id={wallet} evidence="derived" onOpen={open} />
      <EntityChip kind="program" id={wallet} evidence="hypothesis" onOpen={open} />
      <EntityChip kind="tx" id={`5Kq9${"bT3x".repeat(20)}Zt7W`} onOpen={open} />
      <EntityChip
        kind="wallet"
        id={wallet}
        label="The wallet that paid for the first forty launches"
        evidence="derived"
        onOpen={open}
      />
      <EntityChip kind="wallet" id={wallet} disabled onOpen={open} />
    </div>
  ),
};
