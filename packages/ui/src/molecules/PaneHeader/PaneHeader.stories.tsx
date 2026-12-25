import type { Meta, StoryObj } from "@storybook/react-vite";
import { IconButton } from "../../atoms/IconButton";
import { TooltipProvider } from "../../atoms/Tooltip";
import { Toolbar, ToolbarGroup } from "../Toolbar";
import { PaneHeader } from "./PaneHeader";

const toolbar = (
  <Toolbar label="File">
    <ToolbarGroup>
      <IconButton icon="copy" label="Copy the file" />
      <IconButton icon="external-link" label="Open outside" />
    </ToolbarGroup>
  </Toolbar>
);

const meta = {
  title: "Molecules/PaneHeader",
  component: PaneHeader,
  tags: ["snapshot"],
  args: { title: "TX-0001.json", subtitle: "receipts/solana/2026-06-01", toolbar },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-4)", width: "var(--inspector-min)" }}>
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof PaneHeader>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The title alone, with a path too long for the row, and a title too long for it. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-4)" }}>
      <PaneHeader title="Inspector" />
      <PaneHeader
        title="TX-0001.json"
        subtitle="receipts/solana/2026-06-01/launch-desk/first-pass"
        toolbar={toolbar}
      />
      <PaneHeader title="A title that is a good deal longer than the pane is wide" />
    </div>
  ),
};
