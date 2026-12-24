import type { Meta, StoryObj } from "@storybook/react-vite";
import { Amount } from "../../atoms/Amount";
import { Timestamp } from "../../atoms/Timestamp";
import { TooltipProvider } from "../../atoms/Tooltip";
import { Address } from "../Address";
import { PropertyRow } from "./PropertyRow";

const wallet = "GeUnfVQFq3pWbTjvbz2AAbsjtyvAa1F3";
const list = { margin: "var(--space-0)" } as const;

const meta = {
  title: "Molecules/PropertyRow",
  component: PropertyRow,
  tags: ["snapshot"],
  args: {
    label: "Address",
    children: <Address value={wallet} kind="wallet" />,
    copyValue: wallet,
  },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-4)", width: "var(--inspector-min)" }}>
        <TooltipProvider>
          <dl style={list}>
            <Story />
          </dl>
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof PropertyRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Hover: Story = { parameters: { hover: "dt" } };

export const Empty: Story = {
  render: () => <PropertyRow label="Label" />,
};

/** An address to copy, an amount, a time, words over two lines, and nothing. */
export const AllStates: Story = {
  render: () => (
    <>
      <PropertyRow label="Address" copyValue={wallet}>
        <Address value={wallet} kind="wallet" />
      </PropertyRow>
      <PropertyRow label="Received">
        <Amount value={918_524_820n} unit="SOL" />
      </PropertyRow>
      <PropertyRow label="First seen">
        <Timestamp value="2026-06-01T00:03:00Z" />
      </PropertyRow>
      <PropertyRow label="Why it was looked at">
        It paid the creator an hour before the launch, and nobody else.
      </PropertyRow>
      <PropertyRow label="Label" />
    </>
  ),
};
