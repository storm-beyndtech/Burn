import { TooltipProvider } from "@burn/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { PdfViewer } from "./PdfViewer";

const retry = () => {};

const meta = {
  title: "Viewers/PdfViewer",
  component: PdfViewer,
  tags: ["snapshot"],
  args: { src: "about:blank", title: "report.pdf" },
  decorators: [
    (Story) => (
      <TooltipProvider>
        <div style={{ height: "18rem" }}>
          <Story />
        </div>
      </TooltipProvider>
    ),
  ],
} satisfies Meta<typeof PdfViewer>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** `Error` would hide the global, so the story takes that name only in the workshop. */
export const ErrorStory: Story = {
  name: "Error",
  args: { src: null, error: "It isn't a PDF.", onRetry: retry },
};

export const Loading: Story = {
  args: { src: null, loading: true },
  // The label waits, so a picture must too.
  play: async ({ canvas }) => {
    await canvas.findByText("Loading the document");
  },
};

/** The place its pages take, and a browser with no reader of its own. */
export const AllStates: Story = {
  render: (args) => (
    <div style={{ display: "grid", grid: "100% / 1fr 1fr", gap: "var(--space-4)", height: "100%" }}>
      <PdfViewer {...args} />
      <PdfViewer {...args} supported={false} />
    </div>
  ),
};
