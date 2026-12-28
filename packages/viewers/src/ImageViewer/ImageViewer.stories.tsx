import { TooltipProvider } from "@burn/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ImageViewer } from "./ImageViewer";

/** Made up: a few bars, so a stretched picture would show. */
const src = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#777"/><g fill="#ddd"><rect x="40" y="90" width="40" height="80"/><rect x="100" y="50" width="40" height="120"/><rect x="160" y="110" width="40" height="60"/><rect x="220" y="30" width="40" height="140"/></g></svg>',
)}`;
const retry = () => {};

const meta = {
  title: "Viewers/ImageViewer",
  component: ImageViewer,
  tags: ["snapshot"],
  args: { src, alt: "evidence/chart.svg" },
  decorators: [
    (Story) => (
      <TooltipProvider>
        <div style={{ height: "18rem" }}>
          <Story />
        </div>
      </TooltipProvider>
    ),
  ],
} satisfies Meta<typeof ImageViewer>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** `Error` would hide the global, so the story takes that name only in the workshop. */
export const ErrorStory: Story = {
  name: "Error",
  args: { src: null, error: "The file is no longer in the case.", onRetry: retry },
};

export const Loading: Story = {
  args: { src: null, loading: true },
  // The label waits, so a picture must too.
  play: async ({ canvas }) => {
    await canvas.findByText("Loading the picture");
  },
};

/** A picture, and one that cannot be read. */
export const AllStates: Story = {
  render: (args) => (
    <div style={{ display: "grid", grid: "100% / 1fr 1fr", gap: "var(--space-4)", height: "100%" }}>
      <ImageViewer {...args} />
      <ImageViewer {...args} src={null} error="The file is no longer in the case." />
    </div>
  ),
};
