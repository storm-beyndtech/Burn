import type { Meta, StoryObj } from "@storybook/react-vite";
import { Timestamp } from "./Timestamp";

const AT = "2026-08-24T21:43:42Z";

const meta = {
  title: "Atoms/Timestamp",
  component: Timestamp,
  tags: ["snapshot"],
  args: { value: AT },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Timestamp>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** No time: shown as undated, never guessed. */
export const Empty: Story = { args: { value: "" } };

/** Each format in each zone, and an undated value. `rel` is set three hours back from now. */
export const AllStates: Story = {
  render: () => {
    const threeHoursAgo = Date.now() - 3 * 3600 * 1000 - 5000;
    return (
      <div style={{ display: "grid", gap: "var(--space-2)" }}>
        {(["UTC", "WAT"] as const).map((tz) =>
          (["abs", "clock"] as const).map((format) => (
            <Timestamp key={`${tz}-${format}`} value={AT} format={format} tz={tz} />
          )),
        )}
        <Timestamp value={threeHoursAgo} format="rel" />
        <Timestamp value="" />
      </div>
    );
  },
};
