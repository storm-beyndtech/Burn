import type { Meta, StoryObj } from "@storybook/react-vite";
import { Swatch } from "./Swatch";

const meta = {
  title: "Atoms/Swatch",
  component: Swatch,
  tags: ["snapshot"],
  args: { token: "accent" },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Swatch>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

const tokens = ["surface0", "surface1", "surface2", "text", "accent", "ember"] as const;
const row = { display: "flex", gap: "var(--space-2)", alignItems: "center" } as const;

/** Every shape at both sizes, over the tokens a theme option shows. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-4)" }}>
      {(["square", "circle", "line", "dashes"] as const).map((shape) =>
        (["sm", "md"] as const).map((size) => (
          <div key={`${shape}-${size}`} style={row}>
            {tokens.map((token) => (
              <Swatch key={token} token={token} shape={shape} size={size} />
            ))}
          </div>
        )),
      )}
    </div>
  ),
};
