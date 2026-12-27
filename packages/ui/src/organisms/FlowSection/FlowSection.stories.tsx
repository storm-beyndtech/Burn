import type { Meta, StoryObj } from "@storybook/react-vite";
import { TooltipProvider } from "../../atoms/Tooltip";
import { type FlowParty, FlowSection, type FlowSectionProps } from "./FlowSection";

const open = () => {};
const sol = (units: bigint) => ({ units, decimals: 9, symbol: "SOL" });
const from: FlowParty[] = [
  {
    id: "WAL-002",
    name: "WAL-002",
    job: { label: "Money in", token: "jobMoneyIn" },
    total: sol(68_000_000_000n),
    transfers: 11,
  },
  {
    id: "WAL-003",
    name: "GeUnfVQFsKLTJ7wbVGXhTnpTNd6RAsPzzPhy3qzca1F3",
    address: true,
    total: sol(29_945_678n),
    transfers: 1,
  },
];
const to = Array.from(
  { length: 12 },
  (_, index): FlowParty => ({
    id: `W-${index}`,
    name: `WAL-${String(index + 10).padStart(3, "0")}`,
    total: sol(BigInt(12 - index) * 210_000_000n),
    transfers: index === 0 ? 1204 : 1,
  }),
);
const args: FlowSectionProps = {
  figures: [
    {
      label: "Received",
      flow: "in",
      total: sol(68_029_945_678n),
      detail: "12 transfers",
      share: 1,
    },
    {
      label: "Sent",
      flow: "out",
      total: sol(16_380_000_000n),
      detail: "1,215 transfers",
      share: 0.24,
    },
  ],
  lists: [
    { title: "From", parties: from },
    { title: "To", parties: to },
  ],
  onOpen: open,
};
const row = '[data-testid="flow-party"]';

const meta = {
  title: "Organisms/FlowSection",
  component: FlowSection,
  tags: ["snapshot"],
  args,
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-4)", width: "var(--inspector-width)" }}>
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof FlowSection>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Hover: Story = { parameters: { hover: row } };

export const Focus: Story = {
  play: ({ canvasElement }) => canvasElement.querySelector<HTMLElement>(row)?.focus(),
};

/** One way only, one transfer, and amounts that can't be added up. */
export const AllStates: Story = {
  render: () => {
    const [received, sent] = args.figures;
    if (!received || !sent) throw new Error("no figures");
    return (
      <div style={{ display: "grid", gap: "var(--space-8)" }}>
        <FlowSection figures={[received]} lists={args.lists.slice(0, 1)} onOpen={open} />
        <FlowSection
          figures={[{ ...sent, label: "Moved", flow: "through" }]}
          lists={[]}
          onOpen={open}
        />
        <FlowSection
          figures={[
            { ...received, total: null, share: null },
            { ...sent, share: null },
          ]}
          lists={[]}
          onOpen={open}
        />
      </div>
    );
  },
};
