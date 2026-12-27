import type { Meta, StoryObj } from "@storybook/react-vite";
import { Badge } from "../../atoms/Badge";
import { EvidenceTag } from "../../atoms/EvidenceTag";
import { TooltipProvider } from "../../atoms/Tooltip";
import { SubjectHeader } from "./SubjectHeader";

const close = () => {};

const meta = {
  title: "Molecules/SubjectHeader",
  component: SubjectHeader,
  tags: ["snapshot"],
  args: {
    kind: "Wallet",
    title: "WAL-001",
    marks: <Badge>Funder</Badge>,
    copyValue: "GeUnfVQFsKLTJ7wbVGXhTnpTNd6RAsPzzPhy3qzca1F3",
    onClose: close,
  },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-4)", width: "var(--inspector-width)" }}>
        <TooltipProvider>
          <Story />
        </TooltipProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof SubjectHeader>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** A name alone, a claim's own words, and a tool's name with why it ended. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-8)" }}>
      <SubjectHeader kind="Token" title="TOK-014" />
      <SubjectHeader
        kind="Claim"
        words
        title="The same wallet stands behind eight of the twelve launches."
        marks={<EvidenceTag kind="derived" />}
        onClose={close}
      />
      <SubjectHeader
        kind="Agent call"
        mono
        title="chain_history"
        marks={<Badge>Refused</Badge>}
        note="The run's budget of 200 RPC calls is spent."
        onClose={close}
      />
    </div>
  ),
};
