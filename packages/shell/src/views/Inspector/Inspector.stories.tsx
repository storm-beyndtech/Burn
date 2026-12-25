import { buildIndex, type CaseFile, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { TooltipProvider } from "@burn/ui";
import { createSelectionStore } from "@burn/viz";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { Inspector } from "./Inspector";

/** The launch desk's notes and every transfer a claim cites, all made up. Built once. */
let desk: Promise<CaseIndex> | undefined;
const loadDesk = () => {
  desk ??= generateLaunchDesk(1).then((files) => {
    const transfers = files.find((file) => file.path === "data/derived/transfers.csv");
    if (!transfers) throw new Error("the launch desk has no transfers");
    const notes = files.filter((file) => file.path.endsWith(".md"));
    const cited = new Set(
      notes.flatMap(({ content }: CaseFile) => content.match(/[1-9A-HJ-NP-Za-km-z]{80,90}/g) ?? []),
    );
    const [header, ...rows] = transfers.content.trim().split("\n");
    const kept = rows.filter((row) => cited.has(row.slice(0, row.indexOf(","))));
    return buildIndex([{ ...transfers, content: `${[header, ...kept].join("\n")}\n` }, ...notes]);
  });
  return desk;
};

/** The node the case names so; the desk's names are fixed by its seed. */
function named(
  index: CaseIndex,
  kind: "wallet" | "tx" | "hypothesis" | "unresolved",
  name?: string,
) {
  const ids = [...(index.nodesByKind.get(kind) ?? [])];
  const found = ids.find(
    (id) =>
      name === undefined ||
      id.endsWith(`:${name}`) ||
      index.graph.getNodeAttributes(id).label === name,
  );
  if (!found) throw new Error(`the desk has no ${kind} ${name}`);
  return found;
}

type DemoProps = {
  index: CaseIndex | null;
  error?: string;
  selected?: readonly string[];
  height?: string;
};

function Demo({ index, error, selected = [], height = "56rem" }: DemoProps) {
  const store = useMemo(() => {
    const created = createSelectionStore();
    created.getState().select(selected);
    return created;
  }, [selected]);
  return (
    <TooltipProvider>
      <div style={{ inlineSize: "var(--inspector-max)", height }}>
        <Inspector index={index} error={error ?? null} store={store} />
      </div>
    </TooltipProvider>
  );
}

const meta = {
  title: "Shell/Views/Inspector",
  component: Demo,
  tags: ["snapshot"],
  loaders: [async () => ({ desk: await loadDesk() })],
  args: { index: null },
} satisfies Meta<typeof Demo>;

export default meta;

type Story = StoryObj<typeof meta>;

const indexOf = (loaded: Record<string, unknown>) => loaded.desk as CaseIndex;

/** A wallet: what the case calls it, what is claimed about it, and what backs that. */
export const Default: Story = {
  render: (_args, { loaded }) => (
    <Demo
      index={indexOf(loaded)}
      selected={[named(indexOf(loaded), "wallet", "INT-017")]}
      height="72rem"
    />
  ),
};

export const Empty: Story = {
  render: (_args, { loaded }) => <Demo index={indexOf(loaded)} height="16rem" />,
};

export const Loading: Story = {
  args: { height: "36rem" },
  // The labels wait, so a picture must too.
  play: async ({ canvasElement }) => {
    for (let tries = 0; tries < 100; tries += 1) {
      const labels = [...canvasElement.querySelectorAll('[role="status"] p')];
      if (labels.length > 0 && labels.every((label) => label.textContent)) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("the labels did not appear");
  },
};

/** A transaction, a hypothesis, something only named, and a case that couldn't be read. */
export const AllStates: Story = {
  render: (_args, { loaded }) => {
    const index = indexOf(loaded);
    return (
      <div style={{ display: "flex", gap: "var(--space-6)" }}>
        <Demo index={index} selected={[named(index, "tx", "TX-002")]} height="72rem" />
        <Demo index={index} selected={[named(index, "hypothesis", "HYP-001")]} height="72rem" />
        <Demo index={index} selected={[named(index, "unresolved")]} height="72rem" />
        <Demo index={null} error="EACCES: permission denied, open 'notes/a.md'" height="72rem" />
      </div>
    );
  },
};
