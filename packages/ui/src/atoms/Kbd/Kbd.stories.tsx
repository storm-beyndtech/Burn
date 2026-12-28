import type { Meta, StoryObj } from "@storybook/react-vite";
import { Kbd } from "./Kbd";

const meta = {
  title: "Atoms/Kbd",
  component: Kbd,
  tags: ["snapshot"],
  args: { keys: ["Mod", "K"] },
} satisfies Meta<typeof Kbd>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** One key, two, a chord of four, and the keys that have a sign of their own. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-2)", justifyItems: "start" }}>
      <Kbd keys={["Escape"]} />
      <Kbd keys={["Mod", "P"]} />
      <Kbd keys={["Mod", "Alt", "Shift", "Z"]} />
      <Kbd keys={["Mod", "Alt", "ArrowRight"]} />
      <Kbd keys={["Enter"]} />
    </div>
  ),
};
