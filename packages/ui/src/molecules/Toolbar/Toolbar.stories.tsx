import type { Meta, StoryObj } from "@storybook/react-vite";
import { IconButton } from "../../atoms/IconButton";
import { TooltipProvider } from "../../atoms/Tooltip";
import { Toolbar, ToolbarGroup } from "./Toolbar";

function MapTools() {
  return (
    <Toolbar label="Map">
      <ToolbarGroup>
        <IconButton icon="filter" label="Filters" pressed />
        <IconButton icon="search" label="Search" />
      </ToolbarGroup>
      <ToolbarGroup>
        <IconButton icon="refresh" label="Re-layout" />
        <IconButton icon="maximise" label="Fit to view" />
      </ToolbarGroup>
    </Toolbar>
  );
}

const meta = {
  title: "Molecules/Toolbar",
  component: Toolbar,
  tags: ["snapshot"],
  args: { label: "Map", children: null },
  render: () => <MapTools />,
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
} satisfies Meta<typeof Toolbar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Keyboard focus on the second button, reached with the arrow key. */
export const Focus: Story = {
  play: async ({ canvasElement }) => {
    const first = canvasElement.querySelector<HTMLElement>('[role="toolbar"] button');
    if (!first) throw new Error("no button to focus");
    first.focus();
    first.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    for (let tries = 0; tries < 100; tries += 1) {
      if (document.querySelector('[role="tooltip"]')) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("the tooltip did not open on focus");
  },
};

/** One group and two groups. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-4)", justifyItems: "start" }}>
      <Toolbar label="Timeline">
        <ToolbarGroup>
          <IconButton icon="play" label="Play" />
          <IconButton icon="replay" label="Replay" />
        </ToolbarGroup>
      </Toolbar>
      <MapTools />
    </div>
  ),
};
