import type { Meta, StoryObj } from "@storybook/react-vite";
import { ErrorState } from "./ErrorState";

const detail = "HTTP 429 from the endpoint\nToo many requests: wait 10s, then try again";

const meta = {
  title: "Molecules/ErrorState",
  component: ErrorState,
  tags: ["snapshot"],
  args: { title: "The wallet couldn't be read", detail, onRetry: () => {} },
  decorators: [
    (Story) => (
      <div style={{ width: "var(--inspector-max)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ErrorState>;

export default meta;

type Story = StoryObj<typeof meta>;

/** `Error` would hide the global, so the story takes that name only in the workshop. */
export const ErrorStory: Story = { name: "Error" };

/** The title alone, one to try again, and an error with a long word to copy. */
export const AllStates: Story = {
  render: () => (
    <>
      <ErrorState title="This view stopped working" />
      <ErrorState title="No answer from the endpoint" onRetry={() => {}} />
      <ErrorState
        title="The receipt doesn't match its hash"
        detail={`expected ${"3f9a".repeat(16)}\nfound ${"07cd".repeat(16)}`}
        onRetry={() => {}}
      />
    </>
  ),
};
