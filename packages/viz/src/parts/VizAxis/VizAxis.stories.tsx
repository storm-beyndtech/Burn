import type { Meta, StoryObj } from "@storybook/react-vite";
import { scaleLinear, scaleUtc } from "d3-scale";
import { VizAxis, type VizAxisProps } from "./VizAxis";

const T0 = Date.parse("2026-08-24T20:00:00Z");
const T1 = Date.parse("2026-08-24T22:00:00Z");
const time = scaleUtc().domain([T0, T1]).range([0, 560]);
const amount = scaleLinear().domain([0, 1250]).range([160, 0]);
const clock = (value: Date) => value.toISOString().slice(11, 16);

/** The axis over time, the form the timeline uses. */
const TimeAxis = (props: VizAxisProps<Date>) => <VizAxis {...props} />;

const meta = {
  title: "Viz/Parts/VizAxis",
  component: TimeAxis,
  tags: ["snapshot"],
  args: { scale: time, orientation: "bottom", format: clock },
  render: (args) => (
    <svg width="640" height="48" fill="none" role="img" aria-label="Time axis">
      <g transform="translate(40,12)">
        <TimeAxis {...args} />
      </g>
    </svg>
  ),
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TimeAxis>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** A time axis on the top and bottom edges of a chart, and an amount axis down each side. */
export const AllStates: Story = {
  render: () => (
    <svg width="680" height="240" fill="none" role="img" aria-label="Axes">
      <g transform="translate(60,24)">
        <VizAxis scale={time} orientation="top" format={clock} />
      </g>
      <g transform="translate(60,200)">
        <VizAxis scale={time} orientation="bottom" format={clock} />
      </g>
      <g transform="translate(52,32)">
        <VizAxis scale={amount} orientation="left" />
      </g>
      <g transform="translate(628,32)">
        <VizAxis scale={amount} orientation="right" />
      </g>
    </svg>
  ),
};
