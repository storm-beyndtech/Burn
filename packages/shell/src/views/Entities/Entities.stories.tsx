import { buildIndex, type CaseFile, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { createSelectionStore } from "@burn/viz";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { createViewStateStore } from "../../layout/view-state";
import { Entities } from "./Entities";

/** The launch desk's notes and the first of its transfers, all made up. Built once. */
let desk: Promise<CaseIndex> | undefined;
const loadDesk = () => {
  desk ??= generateLaunchDesk(1).then((files) => {
    const transfers = files.find((file) => file.path === "data/derived/transfers.csv");
    if (!transfers) throw new Error("the launch desk has no transfers");
    const notes = files.filter((file: CaseFile) => file.path.endsWith(".md"));
    const some = transfers.content.split("\n").slice(0, 2_001).join("\n");
    return buildIndex([{ ...transfers, content: `${some}\n` }, ...notes]);
  });
  return desk;
};
/** What was typed and chosen before, as when the view comes back. */
const having = (kind: string, query = "") => {
  const memory = createViewStateStore();
  memory.set("entities/kind", kind);
  memory.set("entities/query", query);
  return memory;
};

const meta = {
  title: "Shell/Views/Entities",
  component: Entities,
  tags: ["snapshot"],
  args: { index: null, stateKey: "entities", onOpenFile: () => {} },
  loaders: [async () => ({ index: await loadDesk() })],
  render: (args, { loaded }) => (
    <Entities
      {...args}
      index={args.index ?? (loaded.index as CaseIndex)}
      store={args.store ?? createSelectionStore()}
      memory={args.memory ?? createViewStateStore()}
    />
  ),
  decorators: [
    (Story) => (
      <div
        style={{
          width: "var(--sidebar-min)",
          height: "calc(24 * var(--row-height))",
          background: "var(--surface-1)",
        }}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Entities>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Wallets the case has a name for first, each with its job. */
export const Default: Story = {};

/** A job typed: every wallet that has it. */
export const Active: Story = { args: { memory: having("wallet", "collects") } };

/** Transactions, the newest first. */
export const Transactions: Story = { args: { memory: having("tx") } };

/** Names in the notes that the case has nothing for. */
export const Missing: Story = { args: { memory: having("missing") } };

export const Loading: Story = { render: (args) => <Entities {...args} index={null} /> };

export const Empty: Story = {
  args: { index: buildIndex([{ path: "note.md", content: "# A note\n" }]) },
};

export const ErrorState: Story = { name: "Error", args: { error: "The folder isn't there." } };

export const AllStates: Story = {};
