import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { TooltipProvider } from "../../atoms/Tooltip";
import { StatusBarItem } from "./StatusBarItem";

/** A stand-in for the shell's StatusBar row, so items sit at the bar's height and voice. */
function Bar({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "var(--space-3)",
        height: "var(--statusbar-height)",
        paddingInline: "var(--space-2) var(--space-3)",
        borderBlockStart: "var(--border-width) solid var(--border)",
        background: "var(--surface-0)",
      }}
    >
      {children}
    </div>
  );
}

/** Focuses the named item and resolves once its tooltip is in the page (portalled to the body). */
async function focusItem(item: HTMLElement | undefined) {
  if (!item) throw new Error("no item to focus");
  item.focus();
  for (let tries = 0; tries < 100; tries += 1) {
    if (document.querySelector('[role="tooltip"]')) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("the tooltip did not open on focus");
}

const meta = {
  title: "Molecules/StatusBarItem",
  component: StatusBarItem,
  tags: ["snapshot"],
  args: { icon: "theme", children: "Burn Dark", tooltip: "Change theme", onClick: () => {} },
  decorators: [
    (Story) => (
      // Room above the bar, so an open tooltip lands inside the captured story root.
      <div style={{ paddingBlockStart: "calc(var(--space-8) + var(--space-6))" }}>
        <TooltipProvider>
          <Bar>
            <Story />
          </Bar>
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof StatusBarItem>;

export default meta;

type Story = StoryObj<typeof meta>;

/** A clickable item at rest. */
export const Default: Story = {};

/** The pointer over it: the hover fill and the foreground colour. No tooltip here: it would open
 mid-capture after the hover delay; Focus shows it open. */
export const Hover: Story = {
  args: { tooltip: undefined },
  parameters: { hover: '[data-testid="status-bar-item"]' },
};

/** Keyboard focus: the focus ring, with its tooltip open. */
export const Focus: Story = {
  play: ({ canvasElement }) =>
    focusItem(
      canvasElement.querySelector<HTMLElement>('[data-testid="status-bar-item"]') ?? undefined,
    ),
};

/** Pressed, and held while the menu it opens is open. */
export const Active: Story = {
  // No tooltip: the pointer the Hover story left behind would open it mid-capture.
  args: { "aria-haspopup": "listbox", "aria-expanded": true, tooltip: undefined },
};

/** A read-out with no click, items with and without an icon, and the pressed look. The read-out
 comes first: the pointer the Hover story left behind rests on it, which has no hover look. */
export const AllStates: Story = {
  render: () => (
    <>
      <StatusBarItem>1,204 entities · 3,318 relations</StatusBarItem>
      <StatusBarItem icon="theme" tooltip="Change theme" onClick={() => {}}>
        Burn Dark
      </StatusBarItem>
      <StatusBarItem icon="warning">2 gaps</StatusBarItem>
      <StatusBarItem icon="theme" onClick={() => {}} aria-haspopup="listbox" aria-expanded>
        Rugburn Light
      </StatusBarItem>
    </>
  ),
};
