import { iconNames } from "@burn/icons";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Icon } from "./Icon";

const meta = {
  title: "Atoms/Icon",
  component: Icon,
  tags: ["snapshot"],
  args: { name: "explorer" },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Icon>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Disabled controls draw their icon in `--text-faint`, like disabled text. */
export const Disabled: Story = {
  args: { tone: "faint" },
};

const tones = [
  "default",
  "active",
  "faint",
  "accent",
  "danger",
  "warning",
  "success",
  "info",
] as const;
const row = {
  display: "flex",
  gap: "var(--space-3)",
  alignItems: "center",
  flexWrap: "wrap",
} as const;

/** Every role in the registry at each size, then every tone. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-4)" }}>
      {(["sm", "md", "lg"] as const).map((size) => (
        <div key={size} style={row}>
          {iconNames.map((name) => (
            <Icon key={name} name={name} size={size} />
          ))}
        </div>
      ))}
      <div style={row}>
        {tones.map((tone) => (
          <Icon key={tone} name="warning" tone={tone} label={`${tone} warning`} />
        ))}
      </div>
    </div>
  ),
};
