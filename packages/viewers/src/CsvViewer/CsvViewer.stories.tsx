import { TooltipProvider } from "@burn/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { CaseLinks } from "../links";
import { CsvViewer } from "./CsvViewer";

const nothing = () => {};
/** Made up, in the letters an address can have: it never holds a zero. */
const key = (n: number) => {
  const name = String(n).replaceAll("0", "o");
  return `${name}MadeUp`.padEnd(40, "x") + name.padStart(4, "z");
};
const text = `signature,block_time,source,target,lamports,note\n${Array.from(
  { length: 60 },
  (_, n) =>
    `${key(n + 1).repeat(2)},2026-06-01T00:${String(n).padStart(2, "0")}:10Z,WAL-001,${key((n % 7) + 1)},${(n * 7919 + 13) * 1000},${n % 5 === 0 ? '"a note, with more words than its column has room for"' : ""}`,
).join("\n")}\n`;
const named = (value: string) =>
  value === "WAL-001" || value === key(3) ? { type: "node", id: value, title: value } : null;
const links: CaseLinks = { linked: named, named };

const meta = {
  title: "Viewers/CsvViewer",
  component: CsvViewer,
  tags: ["snapshot"],
  args: { path: "transfers/june.csv", text, links, onOpen: nothing },
  decorators: [
    (Story) => (
      <TooltipProvider>
        <div style={{ height: "46rem" }}>
          <Story />
        </div>
      </TooltipProvider>
    ),
  ],
} satisfies Meta<typeof CsvViewer>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = { args: { text: "" } };

/** `Error` would hide the global, so the story takes that name only in the workshop. */
export const ErrorStory: Story = {
  name: "Error",
  args: { text: "", error: "It isn't text (UTF-8).", onRetry: nothing },
};

export const Loading: Story = {
  args: { text: "", loading: true },
  // The label waits, so a picture must too.
  play: async ({ canvasElement }) => {
    for (let tries = 0; tries < 100; tries += 1) {
      if (canvasElement.querySelector('[role="status"] p')?.textContent) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("the label did not appear");
  },
};

/** Sorted by amount, at a line, and a file with a quote left open. */
export const AllStates: Story = {
  render: (args) => (
    <div style={{ display: "grid", gridTemplateRows: "repeat(3, 14rem)", gap: "var(--space-4)" }}>
      <CsvViewer {...args} path="transfers/sorted.csv" />
      <CsvViewer {...args} place={{ line: 30 }} />
      <CsvViewer
        {...args}
        path="transfers/open-quote.csv"
        text={'wallet,lamports\n"WAL-001,5000\n'}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const sort = [...canvasElement.querySelectorAll("button")].find(
      ({ textContent }) => textContent === "lamports",
    );
    sort?.click();
  },
};
