import type { Meta, StoryObj } from "@storybook/react-vite";
import { Amount } from "../../atoms/Amount";
import { TooltipProvider } from "../../atoms/Tooltip";
import { Address } from "../../molecules/Address";
import { PropertiesSection, type Property } from "./PropertiesSection";

const address = "GeUnfVQFsKLTJ7wbVGXhTnpTNd6RAsPzzPhy3qzca1F3";
const rows: Property[] = [
  { label: "Address", value: <Address value={address} />, copyValue: address },
  { label: "Received", value: <Amount value={918_524_820n} unit="SOL" /> },
  { label: "First seen", value: "2026-06-01 00:03:00 UTC" },
  { label: "Label", value: null },
];

const meta = {
  title: "Organisms/PropertiesSection",
  component: PropertiesSection,
  tags: ["snapshot"],
  args: { title: "WAL-001", rows },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-4)", width: "var(--inspector-min)" }}>
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof PropertiesSection>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = { args: { rows: [] } };

export const Loading: Story = {
  args: { rows: [], loading: true },
  // The label waits, so a picture must too.
  play: async ({ canvasElement }) => {
    for (let tries = 0; tries < 100; tries += 1) {
      if (canvasElement.querySelector('[role="status"] p')?.textContent) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("the label did not appear");
  },
};

/** What the case says, with one gap in it, and nothing said. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-6)" }}>
      <PropertiesSection title="WAL-001" rows={rows} />
      <PropertiesSection title="WAL-002" rows={[]} />
    </div>
  ),
};
