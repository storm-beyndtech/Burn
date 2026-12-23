import type { Meta, StoryObj } from "@storybook/react-vite";
import { Slider } from "./Slider";

/** Focuses the first thumb and holds an arrow key down: the thumb being moved. */
function holdKey(canvas: HTMLElement) {
  const thumb = canvas.querySelector<HTMLElement>('[role="slider"]');
  if (!thumb) throw new Error("no thumb to hold");
  thumb.focus();
  thumb.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift", bubbles: true }));
}

const meta = {
  title: "Atoms/Slider",
  component: Slider,
  tags: ["snapshot"],
  args: { value: 0.6, min: 0, max: 1, label: "Confidence", onChange: () => {} },
  decorators: [
    (Story) => (
      <div
        style={{ padding: "var(--space-6)", width: "calc(var(--sidebar-min) + var(--space-8))" }}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Slider>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** A time window: two thumbs, the span between them in ember. */
export const Range: Story = {
  args: {
    value: [2, 18],
    min: 0,
    max: 24,
    step: 1,
    label: "Hours",
    format: (hour: number) => `${hour}h`,
  },
};

/** The pointer over it: the thumb's edge brightens. */
export const Hover: Story = { parameters: { hover: '[data-orientation="horizontal"]' } };

/** Keyboard focus: the focus ring on the thumb. */
export const Focus: Story = {
  play: ({ canvasElement }) => {
    canvasElement.querySelector<HTMLElement>('[role="slider"]')?.focus();
  },
};

/** Being moved: the thumb turns ember and grows. */
export const Active: Story = { play: ({ canvasElement }) => holdKey(canvasElement) };

export const Disabled: Story = { args: { disabled: true } };

/** Single and range at rest, and disabled. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-2)" }}>
      <Slider value={0.6} min={0} max={1} onChange={() => {}} label="Confidence" />
      <Slider
        value={[2, 18]}
        min={0}
        max={24}
        step={1}
        onChange={() => {}}
        label="Hours"
        format={(hour) => `${hour}h`}
      />
      <Slider value={0.6} min={0} max={1} onChange={() => {}} label="Confidence" disabled />
    </div>
  ),
};
