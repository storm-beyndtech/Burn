import { FixtureSource } from "@burn/case-model";
import { generateLaunchDesk } from "@burn/fixtures";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { createViewStateStore } from "../../layout/view-state";
import { Explorer, type ExplorerProps } from "./Explorer";

/** The launch desk's own files, made once for every story. Only their paths matter here. */
let desk: Promise<FixtureSource> | undefined;
const loadDesk = () => {
  desk ??= generateLaunchDesk(1).then(
    (files) =>
      new FixtureSource({ files: Object.fromEntries(files.map(({ path }) => [path, ""])) }),
  );
  return desk;
};

type DemoProps = {
  source: ExplorerProps["source"];
  error?: string;
  file?: string;
  height?: string;
};

function Demo({ source, error, file, height = "32rem" }: DemoProps) {
  const store = useMemo(() => createViewStateStore(), []);
  const [shown, setShown] = useState(file);
  return (
    <div style={{ inlineSize: "var(--sidebar-min)", height, background: "var(--surface-1)" }}>
      <Explorer
        source={source}
        error={error ?? null}
        stateKey="explorer"
        store={store}
        {...(shown !== undefined && { shown })}
        onOpen={({ id }) => setShown(id)}
      />
    </div>
  );
}

const meta = {
  title: "Shell/Views/Explorer",
  component: Demo,
  tags: ["snapshot"],
  loaders: [async () => ({ desk: await loadDesk() })],
  args: { source: null },
} satisfies Meta<typeof Demo>;

export default meta;

type Story = StoryObj<typeof meta>;

const until = async (find: () => unknown) => {
  for (let tries = 0; tries < 100; tries += 1) {
    if (find()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("it did not appear");
};
const listed: Story["play"] = ({ canvasElement }) =>
  until(() => canvasElement.querySelector('[role="treeitem"]'));
const deskOf = (loaded: Record<string, unknown>) => loaded.desk as FixtureSource;

/** A case as it opens. */
export const Default: Story = {
  render: (_args, { loaded }) => <Demo source={deskOf(loaded)} height="24rem" />,
  play: listed,
};

const nothing = new FixtureSource({ files: {} });

export const Empty: Story = {
  args: { source: nothing, height: "12rem" },
  play: ({ canvasElement }) =>
    until(() => canvasElement.querySelector('[data-testid="empty-state"]')),
};

/** `Error` would hide the global, so the story takes that name only in the workshop. */
export const ErrorStory: Story = {
  name: "Error",
  args: { error: "00_CASE.md: the front matter has no case_id", height: "16rem" },
};

export const Loading: Story = {
  args: { height: "16rem" },
  // The label waits, so a picture must too.
  play: ({ canvasElement }) =>
    until(() => canvasElement.querySelector('[role="status"] p')?.textContent),
};

/** A wallet's note on screen, in a folder of hundreds. */
export const AllStates: Story = {
  render: (_args, { loaded }) => (
    <Demo source={deskOf(loaded)} file="entities/wallets/WAL-040.md" />
  ),
  play: ({ canvasElement }) => until(() => canvasElement.querySelector('[aria-selected="true"]')),
};
