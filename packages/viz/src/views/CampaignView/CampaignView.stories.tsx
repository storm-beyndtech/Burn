import { buildIndex, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { generateCrew } from "@burn/fixtures/crew";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { unsignedTransfers } from "../../../test/unsigned";
import { createSelectionStore } from "../../store/selection";
import { CampaignView, type CampaignViewState, defaultCampaignViewState } from "./CampaignView";

/** The crew fixture: twelve launches, no creator used twice. Built once for every story. */
interface Cases {
  crew: CaseIndex;
  bare: CaseIndex;
  /** The third launch: the backer is two steps behind it. */
  launch: string;
  backer: string;
}
let cases: Promise<Cases> | undefined;
const loadCases = () => {
  cases ??= generateCrew(1).then(({ files, launches }) => {
    const crew = buildIndex(files);
    const backer = [...(crew.nodesByKind.get("wallet") ?? [])].find(
      (id) => crew.graph.getNodeAttribute(id, "label") === "WAL-001",
    );
    const launch = [...(crew.nodesByKind.get("token") ?? [])].find((id) =>
      id.includes(launches[2]?.mint as string),
    );
    if (!backer || !launch) throw new Error("the crew fixture has a backer and a third launch");
    return {
      crew,
      bare: buildIndex(files.filter((file) => file.path === "00_CASE.md")),
      launch,
      backer,
    };
  });
  return cases;
};
/**
 * The launch desk's first 30 launches and first 20,000 transfers: its creators launch again and
 * again, and its random payments reach nearly everyone.
 */
let desk: Promise<CaseIndex> | undefined;
const loadDesk = () => {
  desk ??= generateLaunchDesk(1).then((files) =>
    buildIndex(
      files.flatMap((file) => {
        if (file.path.endsWith("desk_coins.json")) {
          const content = JSON.stringify(JSON.parse(file.content).slice(0, 30));
          return [{ ...file, content }];
        }
        if (file.path === "data/derived/transfers.csv") {
          const content = `${file.content.split("\n", 20_001).join("\n")}\n`;
          return [{ ...file, content }];
        }
        return file.path.startsWith("entities/wallets/") ? [file] : [];
      }),
    ),
  );
  return desk;
};

type DemoProps = {
  index: CaseIndex | null;
  error?: string;
  state?: Partial<CampaignViewState>;
  selected?: readonly string[];
  height?: string;
};

function Demo({ index, error, state, selected = [], height = "36rem" }: DemoProps) {
  const store = useMemo(() => {
    const created = createSelectionStore();
    created.getState().select(selected);
    return created;
  }, [selected]);
  return (
    <div style={{ position: "relative", height }}>
      <CampaignView
        index={index}
        error={error ?? null}
        store={store}
        {...(state && { state: { ...defaultCampaignViewState, ...state } })}
      />
    </div>
  );
}

const meta = {
  title: "Viz/Views/CampaignView",
  component: Demo,
  tags: ["snapshot"],
  loaders: [async () => ({ cases: await loadCases() })],
  args: { index: null },
  render: (args, { loaded }) => <Demo {...args} index={(loaded.cases as Cases).crew} />,
} satisfies Meta<typeof Demo>;

export default meta;

type Story = StoryObj<typeof meta>;

/** One wallet behind eight of twelve launches, and a likely service set aside. */
export const Default: Story = {};

/** A launch picked: the transfers behind it, from the backer down to the launch. */
export const Reason: Story = {
  render: (args, { loaded }) => {
    const { crew, backer, launch } = loaded.cases as Cases;
    return (
      <Demo
        {...args}
        index={crew}
        state={{ mark: { wallet: backer, launch } }}
        selected={[backer]}
      />
    );
  },
};

/** Every third transfer names no transaction: a mark that rests on one is broken (BW-07-23). */
export const Reported: Story = {
  loaders: [
    async () => ({
      reported: buildIndex(
        unsignedTransfers((await generateCrew(1)).files, (row) => row % 3 === 0),
      ),
    }),
  ],
  render: (args, { loaded }) => {
    const { backer, launch } = loaded.cases as Cases;
    return (
      <Demo
        {...args}
        index={loaded.reported as CaseIndex}
        state={{ mark: { wallet: backer, launch } }}
      />
    );
  },
};

/** The launches no wallet is behind, and why each has none. */
export const Nothing: Story = {
  args: { state: { mark: { wallet: "", launch: "" } } },
};

/** The launch desk, creators only: the wallets that launched more than one token themselves. */
export const Creators: Story = {
  loaders: [async () => ({ desk: await loadDesk() })],
  render: (args, { loaded }) => (
    <Demo {...args} index={loaded.desk as CaseIndex} state={{ steps: 0 }} />
  ),
};

/** The launch desk at full reach: too many wallets to single one out, and it says so. */
export const Dense: Story = {
  loaders: [async () => ({ desk: await loadDesk() })],
  render: (args, { loaded }) => <Demo {...args} index={loaded.desk as CaseIndex} />,
};

/** The case is still loading. */
export const Loading: Story = {
  render: (args) => <Demo {...args} index={null} height="12rem" />,
};

/** A case with no launch list. */
export const Empty: Story = {
  render: (args, { loaded }) => (
    <Demo {...args} index={(loaded.cases as Cases).bare} height="12rem" />
  ),
};

/** The case couldn't be read. */
export const ErrorState: Story = {
  name: "Error",
  args: { error: "data/derived/launches.json: not valid JSON", height: "12rem" },
};

/** Default, loading, empty and error, stacked. */
export const AllStates: Story = {
  render: (_args, { loaded }) => {
    const { crew, bare } = loaded.cases as Cases;
    return (
      <div style={{ display: "grid", gap: "var(--space-2)" }}>
        <Demo index={crew} height="20rem" />
        <Demo index={null} height="6rem" />
        <Demo index={bare} height="6rem" />
        <Demo index={crew} error="the index failed" height="6rem" />
      </div>
    );
  },
};
