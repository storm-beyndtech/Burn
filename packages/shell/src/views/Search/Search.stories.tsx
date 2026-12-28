import type { Meta, StoryObj } from "@storybook/react-vite";
import { createViewStateStore } from "../../layout/view-state";
import { Search } from "./Search";

const files: Record<string, string> = {
  "00_CASE.md":
    "# The launch desk\n\nHub H pays for every launch of the desk.\nNobody has said who holds Hub H.\n",
  "wallets/WAL-001.md": "# Hub H\n\nHub H is [[WAL-001]].\n",
  "data/derived/transfers.csv": `from,to,lamports\n${"Hub H,WAL-014,2500000000\n".repeat(214)}`,
  "evidence/hub-h.png": "",
  "report/desk.pdf": "",
};
const source = {
  list: async () => Object.keys(files).map((path) => ({ kind: "file", path, size: 1 }) as const),
  watch: () => () => {},
  read: async (path: string) => new TextEncoder().encode(files[path]),
};
/** A store with the words already in it, as when the view comes back. */
const having = (words: string) => {
  const store = createViewStateStore();
  store.set("search/query", words);
  return store;
};
/** The search is over once its line says so, without the dots. */
async function over(canvasElement: HTMLElement) {
  for (let tries = 0; tries < 200; tries += 1) {
    const said = canvasElement.querySelector('[role="status"]')?.textContent ?? "";
    if (said !== "" && !said.endsWith("…")) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("the search did not end");
}

const meta = {
  title: "Shell/Views/Search",
  component: Search,
  tags: ["snapshot"],
  args: { source, stateKey: "search", onOpen: () => {}, store: having("hub h") },
  decorators: [
    (Story) => (
      <div
        style={{
          width: "var(--sidebar-max)",
          height: "calc(24 * var(--row-height))",
          background: "var(--surface-1)",
        }}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Search>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Before anything is typed. */
export const Default: Story = { args: { store: createViewStateStore() } };

/** Lines by file, notes first, and what couldn't be searched. */
export const Found: Story = { play: ({ canvasElement }) => over(canvasElement) };

export const Empty: Story = {
  args: { store: having("nobody at all") },
  play: ({ canvasElement }) => over(canvasElement),
};

export const ErrorState: Story = { name: "Error", args: { error: "The folder isn't there." } };

export const AllStates: Story = { play: ({ canvasElement }) => over(canvasElement) };
