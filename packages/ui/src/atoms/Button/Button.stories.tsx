import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, type ButtonProps } from "./Button";

const meta = {
  title: "Atoms/Button",
  component: Button,
  tags: ["snapshot"],
  args: { variant: "secondary", children: "Open receipt" },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-3)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Button>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The pointer over it: the foreground and the strong line. */
export const Hover: Story = { parameters: { hover: '[data-testid="button"]' } };

export const Focus: Story = {
  play: ({ canvasElement }) =>
    canvasElement.querySelector<HTMLElement>('[data-testid="button"]')?.focus(),
};

/** The one thing to do here. */
export const Active: Story = { args: { variant: "primary", children: "Verify" } };

export const Disabled: Story = { args: { disabled: true } };

export const Loading: Story = { args: { loading: true, iconStart: "refresh" } };

const states: Partial<ButtonProps>[] = [
  {},
  { iconStart: "copy" },
  { iconEnd: "external-link" },
  { size: "sm" },
  { disabled: true },
  { loading: true },
];

/** Every variant at rest, with an icon on either side, small, disabled and busy. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      {(["primary", "secondary", "ghost", "danger"] as const).map((variant) => (
        <div key={variant} style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
          {states.map((state) => (
            <Button key={JSON.stringify(state)} variant={variant} {...state}>
              Verify
            </Button>
          ))}
        </div>
      ))}
    </div>
  ),
};
