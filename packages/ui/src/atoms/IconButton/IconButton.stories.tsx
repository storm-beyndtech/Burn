import type { Meta, StoryObj } from "@storybook/react-vite";
import { TooltipProvider } from "../Tooltip";
import { IconButton } from "./IconButton";

/** Focuses the button and resolves once its tooltip is in the page (portalled to the body). */
async function focusButton(canvas: HTMLElement) {
  const button = canvas.querySelector<HTMLElement>('[data-testid="icon-button"]');
  if (!button) throw new Error("no button to focus");
  button.focus();
  for (let tries = 0; tries < 100; tries += 1) {
    if (document.querySelector('[role="tooltip"]')) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("the tooltip did not open on focus");
}

const meta = {
  title: "Atoms/IconButton",
  component: IconButton,
  tags: ["snapshot"],
  args: { icon: "filter", label: "Filters" },
  decorators: [
    (Story) => (
      // Room above, so an open tooltip lands inside the captured story root.
      <div
        style={{ padding: "calc(var(--space-8) + var(--space-6)) var(--space-8) var(--space-6)" }}
      >
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof IconButton>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The pointer over it: the foreground on the hover fill. */
export const Hover: Story = {
  parameters: { hover: '[data-testid="icon-button"]', opens: '[role="tooltip"]' },
};

/** Keyboard focus: the focus ring, with its tooltip and keys open. */
export const Focus: Story = {
  args: { kbd: ["Ctrl", "F"] },
  play: ({ canvasElement }) => focusButton(canvasElement),
};

/** A toggle that is on: the foreground on the active fill. */
export const Active: Story = { args: { pressed: true } };

export const Disabled: Story = { args: { disabled: true } };

export const Loading: Story = { args: { icon: "refresh", label: "Re-layout", loading: true } };

const row = { display: "flex", gap: "var(--space-2)", alignItems: "center" } as const;

/** Both sizes at rest, on, disabled and busy. Hover and focus have their own stories. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      {(["sm", "md"] as const).map((size) => (
        <div key={size} style={row}>
          <IconButton size={size} icon="filter" label="Filters" />
          <IconButton size={size} icon="graph" label="Graph" pressed />
          <IconButton size={size} icon="maximise" label="Fit" disabled />
          <IconButton size={size} icon="refresh" label="Re-layout" loading />
        </div>
      ))}
    </div>
  ),
};
