import type { Meta, StoryObj } from "@storybook/react-vite";
import { Amount } from "./Amount";

const meta = {
  title: "Atoms/Amount",
  component: Amount,
  tags: ["snapshot"],
  args: { value: 918_524_820n, unit: "SOL" },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Amount>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = { args: { value: "" } };

/** Every unit, the smallest and a large one, cut to a glance, both signs, none, and one that can't be read. */
export const AllStates: Story = {
  render: () => (
    <div
      style={{ display: "grid", gap: "var(--space-2)", justifyItems: "end", width: "max-content" }}
    >
      <Amount value={5_000n} unit="SOL" />
      <Amount value={7_000_000_000_000n} unit="SOL" />
      <Amount value={5_000n} unit="lamports" />
      <Amount value={1_500_000_000_000_000_000n} unit="ETH" />
      <Amount value={21_000n} unit="wei" />
      <Amount value={123_456_789n} unit="token" decimals={6} />
      <Amount value={1_234_50} unit="USD" />
      <Amount value={1_200} unit="credits" />
      <Amount value={68_029_945_678n} unit="token" decimals={9} symbol="USDC" brief />
      <Amount value={68_029_945_678n} unit="SOL" brief size="lg" />
      <Amount value={2_500_000_000n} unit="SOL" signed />
      <Amount value={-2_500_000_000n} unit="SOL" signed />
      <Amount value="" unit="SOL" />
      <Amount value="1.5" unit="SOL" />
    </div>
  ),
};
