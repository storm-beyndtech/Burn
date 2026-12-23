import { buildIndex, type CaseFile, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { createSelectionStore } from "../../store/selection";
import { ProofView } from "./ProofView";

/**
 * The launch desk's hypotheses, observations and transaction notes, with every transfer a claim
 * cites, so a gap in a story is one the desk really has. Built once for every story.
 */
interface Slice {
  index: CaseIndex;
  bare: CaseIndex;
}
let slice: Promise<Slice> | undefined;
const loadSlice = () => {
  slice ??= generateLaunchDesk(1).then((files) => {
    const transfers = files.find((file) => file.path === "data/derived/transfers.csv");
    if (!transfers) throw new Error("the launch desk has no transfers");
    const notes = files.filter((file) =>
      /^(?:00_CASE\.md$|hypotheses\/|observations\/|entities\/transactions\/)/.test(file.path),
    );
    const cited = new Set(
      notes.flatMap(({ content }: CaseFile) => content.match(/[1-9A-HJ-NP-Za-km-z]{80,90}/g) ?? []),
    );
    const [header, ...rows] = transfers.content.trim().split("\n");
    const kept = rows.filter((row) => cited.has(row.slice(0, row.indexOf(","))));
    return {
      index: buildIndex([{ ...transfers, content: `${[header, ...kept].join("\n")}\n` }, ...notes]),
      bare: buildIndex(files.filter((file) => file.path === "00_CASE.md")),
    };
  });
  return slice;
};

type DemoProps = {
  index: CaseIndex | null;
  error?: string;
  selected?: readonly string[];
  subject?: string;
  height?: string;
};

function Demo({ index, error, selected = [], subject, height = "32rem" }: DemoProps) {
  const store = useMemo(() => {
    const created = createSelectionStore();
    created.getState().select(selected);
    return created;
  }, [selected]);
  return (
    <div style={{ position: "relative", height }}>
      <ProofView
        index={index}
        error={error ?? null}
        store={store}
        {...(subject !== undefined && { state: { subject } })}
      />
    </div>
  );
}

const meta = {
  title: "Viz/Views/ProofView",
  component: Demo,
  tags: ["snapshot"],
  loaders: [async () => ({ slice: await loadSlice() })],
  args: { index: null },
  render: (args, { loaded }) => <Demo {...args} index={(loaded.slice as Slice).index} />,
} satisfies Meta<typeof Demo>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Nothing picked: every hypothesis and claim, those with gaps first in each list. */
export const Default: Story = {};

/** A hypothesis with evidence on both sides, one observation picked. */
export const Hypothesis: Story = {
  args: { subject: "hypothesis:HYP-001", selected: ["observation:OBS-024"] },
};

/** The first claim that cites a receipt the case doesn't hold. */
export const Gap: Story = {
  render: (args, { loaded }) => {
    const { index } = loaded.slice as Slice;
    const broken = [...(index.nodesByKind.get("claim") ?? [])].sort().find((id) =>
      index.graph.someOutEdge(id, (_edge, { kind }, _from, to) => {
        return kind === "cites" && index.graph.getNodeAttribute(to, "kind") === "unresolved";
      }),
    );
    if (!broken) throw new Error("the launch desk has claims with a missing receipt");
    return <Demo {...args} index={index} subject={broken} height="20rem" />;
  },
};

/** The case is still loading. */
export const Loading: Story = {
  render: (args) => <Demo {...args} index={null} height="12rem" />,
};

/** A case with no hypotheses or claims yet. */
export const Empty: Story = {
  render: (args, { loaded }) => (
    <Demo {...args} index={(loaded.slice as Slice).bare} height="12rem" />
  ),
};

/** The case couldn't be read. */
export const ErrorState: Story = {
  name: "Error",
  args: { error: "hypotheses/HYP-001.md: status is not one the case format has", height: "12rem" },
};

/** Default, loading, empty and error, stacked. */
export const AllStates: Story = {
  render: (_args, { loaded }) => {
    const { index, bare } = loaded.slice as Slice;
    return (
      <div style={{ display: "grid", gap: "var(--space-2)" }}>
        <Demo index={index} subject="hypothesis:HYP-001" height="20rem" />
        <Demo index={null} height="6rem" />
        <Demo index={bare} height="6rem" />
        <Demo index={index} error="the index failed" height="6rem" />
      </div>
    );
  },
};
