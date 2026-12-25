import type { Meta, StoryObj } from "@storybook/react-vite";
import { TooltipProvider } from "../../atoms/Tooltip";
import { type Backlink, BacklinksSection } from "./BacklinksSection";

const open = () => {};
const links: Backlink[] = [
  { from: "00_CASE.md", context: "The money starts at WAL-001, which paid the creator." },
  { from: "WAL-002", context: "" },
  {
    from: "notes/2026-06-01-the-first-hour-of-the-launch.md",
    context: "Before anyone else bought, WAL-001 had already sent twelve payments.",
  },
];
const many = Array.from({ length: 12 }, (_, index) => ({
  from: `WAL-${String(index + 1).padStart(3, "0")}`,
  context: "",
  at: `line ${12 + index * 9}`,
}));

const meta = {
  title: "Organisms/BacklinksSection",
  component: BacklinksSection,
  tags: ["snapshot"],
  args: { links, onOpen: open },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-4)", width: "var(--inspector-min)" }}>
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof BacklinksSection>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Loading: Story = {
  args: { links: [], loading: true },
  // The label waits, so a picture must too.
  play: async ({ canvasElement }) => {
    for (let tries = 0; tries < 100; tries += 1) {
      if (canvasElement.querySelector('[role="status"] p')?.textContent) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("the label did not appear");
  },
};

/** Some, with and without words around them, and more than are listed at first. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-6)" }}>
      <BacklinksSection links={links} onOpen={open} />
      <BacklinksSection links={many} onOpen={open} title="Mentioned in" />
    </div>
  ),
};
