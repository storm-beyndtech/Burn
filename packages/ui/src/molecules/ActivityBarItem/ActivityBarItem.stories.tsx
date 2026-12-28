import type { Meta, StoryObj } from "@storybook/react-vite";
import { TooltipProvider } from "../../atoms/Tooltip";
import { ActivityBarItem } from "./ActivityBarItem";

const meta = {
  title: "Molecules/ActivityBarItem",
  component: ActivityBarItem,
  tags: ["snapshot"],
  args: { viewId: "map", icon: "map", label: "map", place: "behind" },
  decorators: [
    (Story) => (
      <TooltipProvider>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: "var(--activitybar-width)",
            paddingInlineEnd: "var(--space-8)",
            background: "var(--surface-0)",
          }}
        >
          <Story />
        </div>
      </TooltipProvider>
    ),
  ],
} satisfies Meta<typeof ActivityBarItem>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Behind another tab: muted. */
export const Default: Story = {};

export const Hover: Story = {
  parameters: { hover: '[data-testid="activity-bar-item"]', opens: '[role="tooltip"]' },
};

/** Keyboard focus: the ring inside its own square. */
export const Focus: Story = {
  play: ({ canvasElement }) =>
    canvasElement.querySelector<HTMLElement>('[data-testid="activity-bar-item"]')?.focus(),
};

/** In use: raised, with the ember in stripes on its edge, and on its glyph. */
export const Active: Story = { args: { place: "shown", active: true } };

/** Every view: one in use, one put away. Then along the bottom. */
export const AllStates: Story = {
  render: () => (
    <>
      <ActivityBarItem viewId="explorer" icon="explorer" label="files" place="shown" />
      <ActivityBarItem viewId="map" icon="map" label="map" place="shown" active />
      <ActivityBarItem viewId="graph" icon="graph" label="graph" place="behind" />
      <ActivityBarItem viewId="proof" icon="proof" label="proof" place="behind" />
      <ActivityBarItem viewId="campaign" icon="campaign" label="campaign" place="behind" />
      <ActivityBarItem viewId="agents" icon="agent" label="agents" place="behind" />
      <ActivityBarItem viewId="timeline" icon="timeline" label="timeline" place="hidden" />
      <div style={{ display: "flex", width: "calc(var(--activitybar-width) * 3)" }}>
        <ActivityBarItem viewId="map" icon="map" label="map" place="shown" active bar="bottom" />
        <ActivityBarItem viewId="proof" icon="proof" label="proof" place="behind" bar="bottom" />
        <ActivityBarItem viewId="agents" icon="agent" label="agents" place="hidden" bar="bottom" />
      </div>
    </>
  ),
};
