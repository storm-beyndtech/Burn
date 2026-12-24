import { buildIndex, type CaseIndex } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import { builtinThemes, defaultThemes, sigmaSkin } from "@burn/themes";
import { TooltipProvider } from "@burn/ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useMemo, useState } from "react";
import { promoterCase } from "../../../test/promoter-case";
import { createLayoutClient, type LayoutWorker } from "../../layout/layout";
import { computeLayout, type LayoutReply } from "../../layout/layout.worker";
import { createSelectionStore } from "../../store/selection";
import { defaultGraphViewState, GraphView, type GraphViewState } from "./GraphView";

/** The launch-desk fixture, built once for every story. */
let sample: Promise<CaseIndex> | undefined;
const sampleIndex = () => {
  sample ??= generateLaunchDesk(1).then((files) => buildIndex(files));
  return sample;
};

/** The first hypothesis: a neighbourhood with notes, claims and all three tiers. */
const CENTRE = "hypothesis:HYP-001";

/**
 * The layout runs in the page here, from the worker's own code. A module worker's imports are
 * found after Vite's first scan, and the reload that follows would cut a test run short.
 */
function inPageWorker(): LayoutWorker {
  const listeners: ((event: { data: LayoutReply }) => void)[] = [];
  return {
    postMessage: (request) =>
      setTimeout(() => {
        const reply = computeLayout(request);
        for (const listener of listeners) listener({ data: reply });
      }, 0),
    addEventListener: (_type, listener) => listeners.push(listener),
    terminate: () => {
      listeners.length = 0;
    },
  };
}

/** The skin of the theme on the page. */
function pageSkin() {
  const id = document.documentElement.dataset.theme;
  const theme =
    builtinThemes.find((each) => each.id === id) ??
    builtinThemes.find((each) => each.id === defaultThemes.dark);
  if (!theme) throw new Error("no built-in theme");
  return sigmaSkin(theme);
}

/** The page's skin, following the workshop's theme switch, as the app's ThemeProvider does. */
function usePageSkin() {
  const [skin, setSkin] = useState(pageSkin);
  useEffect(() => {
    const watch = new MutationObserver(() => setSkin(pageSkin()));
    watch.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    return () => watch.disconnect();
  }, []);
  return skin;
}

type DemoProps = {
  index: CaseIndex | null;
  error?: string;
  selected?: readonly string[];
  state?: Partial<GraphViewState>;
  height?: string;
};

function Demo({ index, error, selected = [], state, height = "36rem" }: DemoProps) {
  const skin = usePageSkin();
  const store = useMemo(() => {
    const created = createSelectionStore();
    created.getState().select(selected);
    return created;
  }, [selected]);
  const [view, setView] = useState<GraphViewState>({ ...defaultGraphViewState, ...state });
  const layout = useMemo(() => createLayoutClient(inPageWorker), []);
  useEffect(() => () => layout.dispose(), [layout]);
  return (
    <div style={{ position: "relative", height }}>
      <GraphView
        index={index}
        error={error ?? null}
        skin={skin}
        store={store}
        layout={layout}
        state={view}
        onStateChange={setView}
      />
    </div>
  );
}

const local = { mode: "local", depth: 2 } as const;

const meta = {
  title: "Viz/Views/GraphView",
  component: Demo,
  tags: ["snapshot"],
  loaders: [async () => ({ index: await sampleIndex() })],
  decorators: [
    (Story) => (
      <TooltipProvider>
        <Story />
      </TooltipProvider>
    ),
  ],
  args: { index: null },
  render: (args, { loaded }) => <Demo {...args} index={(loaded.index as CaseIndex) ?? null} />,
  // The canvas is ready once the layout has placed the nodes and sigma has drawn them.
  play: async ({ canvasElement }) => {
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      const root = canvasElement.querySelector<HTMLElement>('[data-testid="graph-view"]');
      if (root && root.getAttribute("aria-busy") !== "true" && root.querySelector("canvas")) break;
      if (root && root.dataset.state !== "default") break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  },
} satisfies Meta<typeof Demo>;

export default meta;

type Story = StoryObj<typeof meta>;

/** HYP-001's neighbourhood two rings deep: notes, claims and wallets; solid, dashed and dotted links. */
export const Default: Story = { args: { selected: [CENTRE], state: local } };

/** The case is still loading. */
export const Loading: Story = {
  render: (args) => <Demo {...args} index={null} />,
};

/** Local mode with nothing selected: a prompt, and the way back to the whole graph. */
export const Empty: Story = { args: { state: local } };

/** The case couldn't be read. */
export const ErrorState: Story = {
  name: "Error",
  args: { error: "01_TIMELINE.md: the front matter isn't valid YAML" },
};

/** The filter panel open, with a colour group. */
export const Filters: Story = {
  args: {
    selected: [CENTRE],
    state: { ...local, panelOpen: true, groups: [{ query: "kind:claim", colour: 3 }] },
  },
};

/** The promoter case, where the money out of the buyers names no transaction (BW-07-23). */
export const Reported: Story = {
  loaders: [async () => ({ index: buildIndex(promoterCase(true).files) })],
  args: { state: { mode: "global" } },
};

/** Links from a node to itself, one of each tier, and three on one node. */
export const OwnLinks: Story = {
  loaders: [
    async () => {
      const names = ["Observed", "Derived", "Hypothesis", "Three"];
      const index = buildIndex(
        names.map((name, at) => ({
          path: `${name}.md`,
          content: `# ${name}\n\n[[${names[(at + 1) % names.length]}]]\n`,
        })),
      );
      const [link] = index.graph.mapEdges((_, edge) => edge);
      const tiers = [
        "observed",
        "derived",
        "hypothesis",
        "observed",
        "observed",
        "observed",
      ] as const;
      tiers.forEach((tier, at) => {
        const node = index.graph.nodes()[Math.min(at, 3)] as string;
        const own = {
          ...(link as NonNullable<typeof link>),
          id: `own-${at}`,
          tier,
          from: node,
          to: node,
        };
        index.graph.addDirectedEdgeWithKey(own.id, node, node, own);
      });
      return { index };
    },
  ],
};

/** Default, loading, empty and error, side by side. */
export const AllStates: Story = {
  render: (_args, { loaded }) => {
    const index = (loaded.index as CaseIndex) ?? null;
    return (
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-2)" }}>
        <Demo index={index} selected={[CENTRE]} state={local} height="22rem" />
        <Demo index={null} height="22rem" />
        <Demo index={index} state={local} height="22rem" />
        <Demo index={index} error="the index failed" height="22rem" />
      </div>
    );
  },
};
