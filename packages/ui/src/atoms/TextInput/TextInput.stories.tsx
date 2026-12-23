import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { TextInput, type TextInputProps } from "./TextInput";

function Controlled(props: Omit<TextInputProps, "onChange">) {
  const [value, setValue] = useState(props.value);
  return <TextInput {...props} value={value} onChange={setValue} />;
}

const meta = {
  title: "Atoms/TextInput",
  component: TextInput,
  tags: ["snapshot"],
  args: { value: "", onChange: () => {}, placeholder: "kind:wallet", "aria-label": "Group query" },
  render: (args) => <Controlled {...args} />,
  decorators: [
    (Story) => (
      <div
        style={{ padding: "var(--space-6)", width: "calc(var(--sidebar-min) - var(--space-6))" }}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TextInput>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Hover: Story = {
  parameters: { hover: '[data-testid="text-input"]' },
};

/** Keyboard focus: the strong line and the ember edge. */
export const Focus: Story = {
  args: { value: "kind:wallet hub" },
  play: ({ canvasElement }) => {
    canvasElement.querySelector<HTMLElement>('[data-testid="text-input"]')?.focus();
  },
};

export const Disabled: Story = { args: { value: "kind:tx", disabled: true } };

/** A query that doesn't parse. */
export const ErrorState: Story = { name: "Error", args: { value: "tag:desk", invalid: true } };

/** Both sizes, empty and filled, with and without an icon, invalid and disabled. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      {(["sm", "md"] as const).map((size) => (
        <div key={size} style={{ display: "grid", gap: "var(--space-2)" }}>
          <TextInput
            size={size}
            aria-label="Empty"
            value=""
            placeholder="kind:wallet"
            onChange={() => {}}
          />
          <TextInput
            size={size}
            aria-label="Filled"
            value="kind:wallet hub"
            iconStart="search"
            onChange={() => {}}
          />
          <TextInput
            size={size}
            aria-label="Invalid"
            value="tag:desk"
            invalid
            onChange={() => {}}
          />
          <TextInput
            size={size}
            aria-label="Disabled"
            value="kind:tx"
            disabled
            onChange={() => {}}
          />
        </div>
      ))}
    </div>
  ),
};
