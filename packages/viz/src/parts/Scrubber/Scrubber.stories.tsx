import { TooltipProvider } from "@burn/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Scrubber } from "./Scrubber";

const T0 = Date.parse("2026-08-24T20:00:00Z");
const T1 = Date.parse("2026-08-24T22:00:00Z");
const MIDDLE = T0 + (T1 - T0) * 0.4;

const meta = {
  title: "Viz/Parts/Scrubber",
  component: Scrubber,
  tags: ["snapshot"],
  args: { domain: [T0, T1], value: MIDDLE, playing: false, onChange: () => {} },
  decorators: [
    (Story) => (
      // Room above, so an open tooltip lands inside the captured story root.
      <div
        style={{
          padding: "calc(var(--space-8) + var(--space-6)) var(--space-6) var(--space-6)",
          width: "var(--palette-width)",
        }}
      >
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof Scrubber>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The pointer over the clock: the rail brightens. */
export const Hover: Story = { parameters: { hover: '[role="slider"]' } };

/** Keyboard focus on the clock: the focus ring. */
export const Focus: Story = {
  play: ({ canvasElement }) => {
    canvasElement.querySelector<HTMLElement>('[role="slider"]')?.focus();
  },
};

/** Scrubbing (an arrow key held down): the head's dot grows. */
export const Active: Story = {
  play: ({ canvasElement }) => {
    const clock = canvasElement.querySelector<HTMLElement>('[role="slider"]');
    if (!clock) throw new Error("no clock");
    clock.focus();
    clock.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  },
};

export const Disabled: Story = { args: { disabled: true } };

/** Paused, playing at the end, and disabled. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-2)" }}>
      <Scrubber domain={[T0, T1]} value={MIDDLE} playing={false} onChange={() => {}} />
      <Scrubber domain={[T0, T1]} value={T1} playing onChange={() => {}} />
      <Scrubber domain={[T0, T1]} value={T0} playing={false} onChange={() => {}} disabled />
    </div>
  ),
};
