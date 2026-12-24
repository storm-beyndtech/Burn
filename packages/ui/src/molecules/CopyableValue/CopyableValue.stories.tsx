import type { Meta, StoryObj } from "@storybook/react-vite";
import { TooltipProvider } from "../../atoms/Tooltip";
import { Address } from "../Address";
import { CopyableValue } from "./CopyableValue";

const wallet = "GeUnfVQFq3pWbTjvbz2AAbsjtyvAa1F3";

const meta = {
  title: "Molecules/CopyableValue",
  component: CopyableValue,
  tags: ["snapshot"],
  args: { value: wallet, display: <Address value={wallet} kind="wallet" /> },
  decorators: [
    (Story) => (
      // Room above, so an open tooltip lands inside the captured story root.
      <div style={{ padding: "var(--space-8) var(--space-6)", width: "var(--inspector-min)" }}>
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof CopyableValue>;

export default meta;

type Story = StoryObj<typeof meta>;

const button = '[data-testid="icon-button"]';

export const Default: Story = {};

export const Hover: Story = { parameters: { hover: button, opens: '[role="tooltip"]' } };

export const Focus: Story = {
  play: async ({ canvasElement }) => {
    canvasElement.querySelector<HTMLElement>(button)?.focus();
    for (let tries = 0; tries < 100; tries += 1) {
      if (document.querySelector('[role="tooltip"]')) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("the tooltip did not open on focus");
  },
};

/** Just pressed. The confirmation goes by itself, so the story holds the clock while it is up. */
export const Active: Story = {
  play: async ({ canvasElement }) => {
    const write = navigator.clipboard.writeText;
    const later = window.setTimeout;
    navigator.clipboard.writeText = async () => {};
    window.setTimeout = ((run: () => void, wait?: number) =>
      wait === 1200 ? 0 : later(run, wait)) as typeof setTimeout;
    try {
      canvasElement.querySelector<HTMLElement>(button)?.click();
      for (let tries = 0; tries < 100; tries += 1) {
        if (canvasElement.querySelector('[role="status"]')?.textContent) return;
        await new Promise((resolve) => later(resolve, 20));
      }
      throw new Error("it never said it was copied");
    } finally {
      navigator.clipboard.writeText = write;
      window.setTimeout = later;
    }
  },
};

/** The value itself, a shorter way to show it, and one too long for its line. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-2)", justifyItems: "start" }}>
      <CopyableValue value="OBS-014" />
      <CopyableValue value={wallet} display={<Address value={wallet} />} />
      <CopyableValue value={`5Kq9${"bT3x".repeat(20)}Zt7W`} />
    </div>
  ),
};
