import type { Meta, StoryObj } from "@storybook/react-vite";
import { type Column, DataTable } from "./DataTable";

type Row = { line: number; name: string; at: string; amount: number };
const by = (key: "name" | "at" | "amount") => (a: Row, b: Row) =>
  a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0;
const columns: Column<Row>[] = [
  { key: "name", title: "wallet", width: 10, cell: ({ name }) => name, compare: by("name") },
  { key: "at", title: "time", width: 20, cell: ({ at }) => at, compare: by("at") },
  {
    key: "amount",
    title: "lamports",
    align: "end",
    width: 14,
    cell: ({ amount }) => amount,
    compare: by("amount"),
  },
  { key: "note", title: "note", width: 12, cell: () => "a note cut where its column ends" },
];
const rows = Array.from(
  { length: 10_000 },
  (_, n): Row => ({
    line: n + 2,
    name: `INT-${String((n * 37) % 1000).padStart(3, "0")}`,
    at: `2026-06-01T00:${String(n % 60).padStart(2, "0")}:10Z`,
    amount: (n * 7919 + 13) * 1000,
  }),
);
const lineOf = ({ line }: Row) => line;

const meta = {
  title: "Organisms/DataTable",
  component: DataTable<Row>,
  tags: ["snapshot"],
  args: { label: "Made-up transfers", columns, rows, number: lineOf },
  decorators: [
    (Story) => (
      <div style={{ height: "46rem" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof DataTable<Row>>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Hover: Story = {
  parameters: { pseudo: { hover: ["tbody tr:nth-child(3)", "th button"] } },
};

export const Focus: Story = { parameters: { pseudo: { focusVisible: ["th button"] } } };

/** Sorted, at a row, without numbers, and in a pane too narrow for it. */
export const AllStates: Story = {
  render: ({ number: _, ...args }) => (
    <div style={{ display: "grid", gridTemplateRows: "repeat(4, 10rem)", gap: "var(--space-4)" }}>
      <DataTable {...args} label="Sorted" number={lineOf} />
      <DataTable {...args} label="At a row" number={lineOf} place={{ number: 5_000 }} />
      <DataTable {...args} label="Without numbers" />
      <div style={{ inlineSize: "20rem", minBlockSize: 0 }}>
        <DataTable {...args} label="Narrow" number={lineOf} />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const sort = [...canvasElement.querySelectorAll("button")].find(
      ({ textContent }) => textContent === "lamports",
    );
    sort?.click();
    sort?.click();
  },
};
