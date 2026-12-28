import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { FileTree } from "./FileTree";
import type { TreeNode } from "./rows";

const file = (path: string): TreeNode => ({
  path,
  name: path.split("/").at(-1) ?? path,
  kind: "file",
});
const folder = (path: string, children: TreeNode[], count = children.length): TreeNode => ({
  ...file(path),
  kind: "folder",
  children,
  count,
});
const wallet = (n: number) => file(`entities/wallets/WAL-${String(n).padStart(3, "0")}.md`);

/** Made up, in the shape a case has. */
const nodes: TreeNode[] = [
  folder("data", [file("data/launches.json"), file("data/transfers.csv")]),
  folder("entities", [folder("entities/wallets", [wallet(1), wallet(2), wallet(3), wallet(4)])], 4),
  folder("observations", [file("observations/OBS-001.md")]),
  file("00_CASE.md"),
  file("01_TIMELINE.md"),
  file("queries.sql"),
];
const many: TreeNode[] = [
  folder(
    "wallets",
    Array.from({ length: 10_000 }, (_, n) => wallet(n + 1)),
  ),
];

type DemoProps = { open?: string[]; selected?: string; nodes?: TreeNode[]; height?: string };

function Demo({ open = [], selected, nodes: shown = nodes, height = "20rem" }: DemoProps) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set(open));
  const [current, setCurrent] = useState(selected);
  return (
    <div style={{ inlineSize: "var(--sidebar-min)", height, background: "var(--surface-1)" }}>
      <FileTree
        nodes={shown}
        label="Files"
        expanded={expanded}
        onExpandedChange={setExpanded}
        onOpen={setCurrent}
        {...(current !== undefined && { selected: current })}
      />
    </div>
  );
}

const meta = {
  title: "Organisms/FileTree",
  component: Demo,
  tags: ["snapshot"],
  args: {},
} satisfies Meta<typeof Demo>;

export default meta;

type Story = StoryObj<typeof meta>;

/** As a case opens: folders shut, each saying how much it holds. */
export const Default: Story = {};

export const Hover: Story = { parameters: { hover: '[data-testid="tree-row"]' } };

/** The tree has the focus, and the ring is on the row the keys are on. */
export const Focus: Story = {
  play: ({ canvasElement }) => {
    const tree = canvasElement.querySelector<HTMLElement>('[role="tree"]');
    tree?.focus();
    tree?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  },
};

/** A file on screen, in its open folders. */
export const Active: Story = {
  args: { open: ["entities", "entities/wallets"], selected: "entities/wallets/WAL-002.md" },
};

/** Everything open, then ten thousand files with one far down on screen. */
export const AllStates: Story = {
  render: () => (
    <div style={{ display: "flex", gap: "var(--space-4)" }}>
      <Demo
        open={["data", "entities", "entities/wallets", "observations"]}
        selected="entities/wallets/WAL-001.md"
        height="28rem"
      />
      <Demo
        nodes={many}
        open={["wallets"]}
        selected="entities/wallets/WAL-9000.md"
        height="28rem"
      />
    </div>
  ),
};
