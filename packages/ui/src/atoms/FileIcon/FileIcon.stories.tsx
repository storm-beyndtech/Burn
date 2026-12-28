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
  ["query", { path: "query.sql", kind: "file" }],
  ["python", { path: "trace.py", kind: "file" }],
  ["javascript", { path: "trace.mjs", kind: "file" }],
  ["shell", { path: "run.sh", kind: "file" }],
  ["pdf", { path: "report.pdf", kind: "file" }],
  ["web page", { path: "report.html", kind: "file" }],
  ["archive", { path: "page-1.json.gz", kind: "file" }],
  ["read first", { path: "README.md", kind: "file" }],
  ["picture", { path: "screen.png", kind: "file" }],
  ["receipt", { path: `receipts/${"0a".repeat(32)}.json`, kind: "file" }],
  ["other", { path: "notes.bin", kind: "file" }],
];

/** Every kind, at both sizes. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      {every.map(([name, props]) => (
        <div key={name} style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
          <FileIcon {...props} />
          <FileIcon {...props} size="sm" />
          <span>{name}</span>
        </div>
      ))}
    </div>
  ),
};
