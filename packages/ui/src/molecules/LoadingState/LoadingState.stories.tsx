import type { Meta, StoryObj } from "@storybook/react-vite";
import { LoadingState } from "./LoadingState";

/** Resolves once every label is in, so a picture never catches the wait before it. */
async function labelled(canvas: HTMLElement) {
  const labels = [...canvas.querySelectorAll('[role="status"] p')];
  for (let tries = 0; tries < 100; tries += 1) {
    if (labels.every((label) => label.textContent)) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("the label did not appear");
}

const meta = {
  title: "Molecules/LoadingState",
  component: LoadingState,
  tags: ["snapshot"],
  decorators: [
    (Story) => (
      <div style={{ width: "var(--sidebar-min)" }}>
        <Story />
      </div>
    ),
  ],
  play: ({ canvasElement }) => labelled(canvasElement),
} satisfies Meta<typeof LoadingState>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Loading: Story = {};

/** Its own label and a longer list. */
export const AllStates: Story = {
  render: () => (
    <>
      <LoadingState />
      <LoadingState label="Reading the case" rows={7} />
    </>
  ),
};
