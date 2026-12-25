import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileIcon, type FileIconProps } from "./FileIcon";

const meta = {
  title: "Atoms/FileIcon",
  component: FileIcon,
  tags: ["snapshot"],
  args: { path: "observations/OBS-001.md", kind: "file" },
  decorators: [
    (Story) => (
      <div style={{ padding: "var(--space-6)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FileIcon>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

const every: [string, FileIconProps][] = [
  ["folder", { path: "entities", kind: "folder" }],
  ["open", { path: "entities", kind: "folder", open: true }],
  ["note", { path: "00_CASE.md", kind: "file" }],
  ["table", { path: "transfers.csv", kind: "file" }],
  ["data", { path: "launches.json", kind: "file" }],
  ["script", { path: "query.sql", kind: "file" }],
  ["picture", { path: "screen.png", kind: "file" }],
  ["receipt", { path: `receipts/${"0a".repeat(32)}.json`, kind: "file" }],
  ["other", { path: "LICENSE", kind: "file" }],
];

/** Every kind, at both sizes. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      {every.map(([name, props]) => (
        <div key={name} style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
          <FileIcon {...props} />
          <FileIcon {...props} size="md" />
          <span>{name}</span>
        </div>
      ))}
    </div>
  ),
};
