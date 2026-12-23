import type { Meta, StoryObj } from "@storybook/react-vite";
import { TooltipProvider } from "../../atoms/Tooltip";
import { FilterChip } from "./FilterChip";

const remove = '[data-testid="icon-button"]';

const meta = {
  title: "Molecules/FilterChip",
  component: FilterChip,
  tags: ["snapshot"],
  args: { label: "08-24 21:00 – 22:00", icon: "timeline", onRemove: () => {} },
  decorators: [
    (Story) => (
      // Room above, so an open tooltip lands inside the captured story root.
      <div
        style={{ padding: "calc(var(--space-8) + var(--space-6)) var(--space-8) var(--space-6)" }}
      >
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof FilterChip>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The pointer over the chip: the strong line. */
export const Hover: Story = { parameters: { hover: '[data-testid="filter-chip"]' } };

/** Keyboard focus on remove: its ring and tooltip. */
export const Focus: Story = {
  play: async ({ canvasElement }) => {
    canvasElement.querySelector<HTMLElement>(remove)?.focus();
    for (let tries = 0; tries < 100; tries += 1) {
      if (document.querySelector('[role="tooltip"]')) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("the tooltip did not open on focus");
  },
};

/** Remove held down (Space, before it is let go): the active fill. */
export const Active: Story = {
  play: ({ canvasElement }) => {
    const button = canvasElement.querySelector<HTMLElement>(remove);
    if (!button) throw new Error("no remove button");
    button.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
  },
};

/** A time window, an entity, a tag, and a label long enough to truncate. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
      <FilterChip label="08-24 21:00 – 22:00" icon="timeline" onRemove={() => {}} />
      <FilterChip label="7xKX…3fQp" icon="wallet" onRemove={() => {}} />
      <FilterChip label="exit" onRemove={() => {}} />
      <FilterChip
        label="kind:wallet label:funder of the launch desk deployer"
        onRemove={() => {}}
      />
    </div>
  ),
};
