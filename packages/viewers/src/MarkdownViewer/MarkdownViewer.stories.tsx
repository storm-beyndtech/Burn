import { TooltipProvider } from "@burn/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { MarkdownViewer } from "./MarkdownViewer";
import { claims, links, note } from "./sample";

const nothing = () => {};

const meta = {
  title: "Viewers/MarkdownViewer",
  component: MarkdownViewer,
  tags: ["snapshot"],
  args: { path: "notes/INT-017.md", source: note, links, onOpen: nothing },
  decorators: [
    (Story) => (
      <TooltipProvider>
        <div style={{ height: "54rem" }}>
          <Story />
        </div>
      </TooltipProvider>
    ),
  ],
} satisfies Meta<typeof MarkdownViewer>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Claims, a warning, a quote, code and a rule. */
export const Claims: Story = { args: { path: "notes/how-sure.md", source: claims } };

export const Empty: Story = { args: { source: "" } };

/** `Error` would hide the global, so the story takes that name only in the workshop. */
export const ErrorStory: Story = {
  name: "Error",
  args: { source: "", error: "It isn't text (UTF-8).", onRetry: nothing },
};

export const Loading: Story = {
  args: { source: "", loading: true },
  // The label waits, so a picture must too.
  play: async ({ canvasElement }) => {
    for (let tries = 0; tries < 100; tries += 1) {
      if (canvasElement.querySelector('[role="status"] p')?.textContent) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("the label did not appear");
  },
};

/** At the line that was asked for, every property shown, and the file's own text. */
export const AllStates: Story = {
  render: (args) => (
    <div style={{ display: "grid", gridTemplateRows: "repeat(3, 17rem)", gap: "var(--space-4)" }}>
      <MarkdownViewer {...args} place={{ line: 18 }} />
      <MarkdownViewer {...args} place={{ line: 12 }} />
      <MarkdownViewer {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const buttons = canvasElement.querySelectorAll<HTMLElement>("button[aria-pressed]");
    buttons[2]?.click();
    for (let tries = 0; tries < 100; tries += 1) {
      if (canvasElement.querySelector(".cm-lineNumbers")) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("the file's own text did not show");
  },
};
