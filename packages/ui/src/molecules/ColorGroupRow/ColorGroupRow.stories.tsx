import type { Meta, StoryObj } from "@storybook/react-vite";
import { TooltipProvider } from "../../atoms/Tooltip";
import { ColorGroupRow } from "./ColorGroupRow";

const meta = {
  title: "Molecules/ColorGroupRow",
  component: ColorGroupRow,
  tags: ["snapshot"],
  args: {
    query: "kind:wallet label:exit",
    token: "vizGroup1",
    onChange: () => {},
    onMove: () => {},
    onRemove: () => {},
  },
  decorators: [
    (Story) => (
      // Room above, so an open tooltip lands inside the captured story root.
      <div
        style={{
          padding: "calc(var(--space-8) + var(--space-6)) var(--space-6) var(--space-6)",
          width: "var(--inspector-min)",
        }}
      >
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof ColorGroupRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The pointer over the row: the hover fill. */
export const Hover: Story = { parameters: { hover: '[data-testid="color-group-row"]' } };

/** Keyboard focus in the query field: the ember leading edge. */
export const Focus: Story = {
  play: ({ canvasElement }) => {
    canvasElement.querySelector<HTMLElement>("input")?.focus();
  },
};

/** A query that doesn't parse: the danger line and the reason under it. */
export const ErrorState: Story = {
  name: "Error",
  args: { query: "colour:red", error: 'Unknown key "colour": use kind:, id: or label:' },
};

/** Three rules in order, the last one invalid. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-1)" }}>
      <ColorGroupRow
        query="kind:wallet label:exit"
        token="vizGroup1"
        onChange={() => {}}
        onMove={() => {}}
        onRemove={() => {}}
      />
      <ColorGroupRow
        query="label:funder"
        token="vizGroup2"
        onChange={() => {}}
        onMove={() => {}}
        onRemove={() => {}}
      />
      <ColorGroupRow
        query="colour:red"
        token="vizGroup3"
        error='Unknown key "colour": use kind:, id: or label:'
        onChange={() => {}}
        onMove={() => {}}
        onRemove={() => {}}
      />
    </div>
  ),
};
