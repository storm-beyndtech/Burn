import type { Meta, StoryObj } from "@storybook/react-vite";
import { Tooltip, TooltipProvider } from "./Tooltip";

// A stand-in trigger until IconButton lands (BW-06-C02): any focusable element works.
const trigger = {
  padding: "var(--space-1) var(--space-2)",
  border: "var(--border-width) solid var(--border)",
  borderRadius: "var(--radius-control)",
  background: "var(--surface-1)",
  color: "var(--text)",
  font: "inherit",
  // The browser's focus ring, in the theme's colour (theme coverage, BW-03-06).
  outlineColor: "var(--focus-ring)",
  outlineOffset: "var(--focus-offset)",
} as const;

/** Focuses a trigger and resolves once its tooltip is in the page (portalled to the body). */
async function openOn(button: HTMLElement | null | undefined) {
  if (!button) throw new Error("no trigger to focus");
  button.focus();
  for (let tries = 0; tries < 100; tries += 1) {
    if (document.querySelector('[role="tooltip"]')) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("the tooltip did not open on focus");
}

const meta = {
  title: "Atoms/Tooltip",
  component: Tooltip,
  tags: ["snapshot"],
  args: {
    content: "Hide explorer",
    kbd: ["Ctrl", "B"],
    children: (
      <button type="button" style={trigger}>
        Explorer
      </button>
    ),
  },
  decorators: [
    (Story) => (
      // Room above the trigger, so the open tooltip lands inside the captured story root.
      <div
        style={{
          padding: "calc(var(--space-8) + var(--space-6)) var(--space-6) var(--space-6)",
        }}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Tooltip>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Closed: only the trigger shows. */
export const Default: Story = {};

/** Focus opens it at once, without the hover delay. */
export const Focus: Story = {
  play: ({ canvasElement }) => openOn(canvasElement.querySelector("button")),
};

/** Every side and a tooltip with no keys, the bottom one open. */
export const AllStates: Story = {
  render: () => (
    <TooltipProvider>
      <div style={{ display: "flex", gap: "var(--space-8)" }}>
        {(["top", "right", "bottom", "left"] as const).map((side) => (
          <Tooltip key={side} side={side} content={`Opens ${side}`} kbd={["Ctrl", "K"]}>
            <button type="button" style={trigger}>
              {side}
            </button>
          </Tooltip>
        ))}
        <Tooltip content="No keys">
          <button type="button" style={trigger}>
            plain
          </button>
        </Tooltip>
      </div>
    </TooltipProvider>
  ),
  play: ({ canvasElement }) =>
    openOn(
      [...canvasElement.querySelectorAll("button")].find(
        (button) => button.textContent === "bottom",
      ),
    ),
  decorators: [
    (Story) => (
      <div style={{ paddingBlockEnd: "var(--space-8)" }}>
        <Story />
      </div>
    ),
  ],
};
