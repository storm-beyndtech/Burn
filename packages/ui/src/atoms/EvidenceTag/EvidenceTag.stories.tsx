import type { Meta, StoryObj } from "@storybook/react-vite";
import { EvidenceTag } from "./EvidenceTag";

const kinds = ["observed", "derived", "hypothesis"] as const;

const meta = {
  title: "Atoms/EvidenceTag",
  component: EvidenceTag,
  tags: ["snapshot"],
  args: { kind: "observed" },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EvidenceTag>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The three tiers, with their word and as the letter alone. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "flex", gap: "var(--space-8)" }}>
      {[false, true].map((compact) => (
        <div key={String(compact)} style={{ display: "grid", gap: "var(--space-2)" }}>
          {kinds.map((kind) => (
            <EvidenceTag key={kind} kind={kind} compact={compact} />
          ))}
        </div>
      ))}
    </div>
  ),
};
